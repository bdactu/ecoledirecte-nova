
const crypto = require("node:crypto");

const API = "https://api.ecoledirecte.com";
const VERSION = process.env.ED_API_VERSION || "4.96.3";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SESSION_COOKIE = "ednova_session";

/* =========================================================
   CHIFFREMENT DE SESSION
========================================================= */

function key() {
  const secret = process.env.NOVA_SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "La variable NOVA_SESSION_SECRET (32 caractères minimum) manque dans Vercel."
    );
  }

  return crypto.createHash("sha256").update(secret).digest();
}

function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);

  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final()
  ]);

  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function decrypt(value) {
  try {
    const raw = Buffer.from(value, "base64url");

    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key(),
      raw.subarray(0, 12)
    );

    decipher.setAuthTag(raw.subarray(12, 28));

    const clear = Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final()
    ]);

    const state = JSON.parse(clear.toString("utf8"));

    if (!state.expiresAt || Date.now() > state.expiresAt) {
      return null;
    }

    return state;
  } catch {
    return null;
  }
}

/* =========================================================
   COOKIES DE SESSION NOVA
========================================================= */

function cookies(req) {
  const out = {};

  for (const part of (req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");

    if (i > 0) {
      out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
  }

  return out;
}

function readSession(req) {
  const jar = cookies(req);
  const count = Math.min(
    5,
    Number(jar[`${SESSION_COOKIE}_count`] || 0)
  );

  if (!count) return null;

  let value = "";

  for (let i = 0; i < count; i++) {
    const part = jar[`${SESSION_COOKIE}_${i}`];

    if (!part) return null;

    value += part;
  }

  return decrypt(value);
}

function setSession(res, state) {
  const value = encrypt(state);
  const chunkSize = 3000;
  const chunks = [];

  for (let i = 0; i < value.length; i += chunkSize) {
    chunks.push(value.slice(i, i + chunkSize));
  }

  if (chunks.length > 5) {
    throw new Error(
      "Session trop volumineuse pour être conservée dans le navigateur."
    );
  }

  const common =
    "Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800";

  const headers = [
    `${SESSION_COOKIE}_count=${chunks.length}; ${common}`
  ];

  for (let i = 0; i < chunks.length; i++) {
    headers.push(
      `${SESSION_COOKIE}_${i}=${chunks[i]}; ${common}`
    );
  }

  for (let i = chunks.length; i < 5; i++) {
    headers.push(
      `${SESSION_COOKIE}_${i}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
    );
  }

  res.setHeader("Set-Cookie", headers);
}

function clearSession(res) {
  const headers = [
    `${SESSION_COOKIE}_count=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
  ];

  for (let i = 0; i < 5; i++) {
    headers.push(
      `${SESSION_COOKIE}_${i}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
    );
  }

  res.setHeader("Set-Cookie", headers);
}

/* =========================================================
   COOKIES ÉCOLEDIRECTE
========================================================= */

function cookieHeader(headers) {
  let list = [];

  if (typeof headers.getSetCookie === "function") {
    list = headers.getSetCookie();
  } else {
    const raw = headers.get("set-cookie");

    if (raw) {
      list = raw.split(/,(?=\s*[^;,=\s]+=[^;,]*)/);
    }
  }

  return list
    .map(x => x.split(";")[0].trim())
    .filter(Boolean);
}

function mergeCookies(state, newCookies) {
  const merged = new Map(
    (state.cookie || "")
      .split(";")
      .filter(Boolean)
      .map(x => {
        const i = x.indexOf("=");

        return [
          x.slice(0, i).trim(),
          x.slice(i + 1).trim()
        ];
      })
  );

  for (const item of newCookies) {
    const i = item.indexOf("=");

    if (i <= 0) continue;

    const name = item.slice(0, i).trim();
    const value = item.slice(i + 1).trim();

    merged.set(name, value);

    if (name.toUpperCase() === "GTK") {
      try {
        state.gtk = decodeURIComponent(value);
      } catch {
        state.gtk = value;
      }
    }
  }

  state.cookie = [...merged]
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function encode(data) {
  return "data=" + encodeURIComponent(JSON.stringify(data || {}));
}

/* =========================================================
   REQUÊTES ÉCOLEDIRECTE
========================================================= */

async function edRequest(
  path,
  data = {},
  state = {},
  verb = "get",
  preserveToken = false,
  includeToken = true,
  includeTwoFactor = true
) {
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": USER_AGENT,
    "Accept": "application/json, text/plain, */*"
  };

  if (state.gtk) {
    headers["X-Gtk"] = state.gtk;
  }

  if (includeToken && state.token) {
    headers["X-Token"] = state.token;
  }

  if (includeTwoFactor && state.twoFactorToken) {
    headers["2FA-Token"] = state.twoFactorToken;
  }

  if (state.cookie) {
    headers["Cookie"] = state.cookie;
  }

  const separator = path.includes("?") ? "&" : "?";

  const response = await fetch(
    `${API}${path}${separator}verbe=${verb}&v=${VERSION}`,
    {
      method: "POST",
      headers,
      body: encode(data),
      cache: "no-store"
    }
  );

  const raw = await response.text();

  let result;

  try {
    result = JSON.parse(raw);
  } catch {
    throw new Error(
      `Réponse ÉcoleDirecte illisible (HTTP ${response.status}).`
    );
  }

  const newCookies = cookieHeader(response.headers);

  if (newCookies.length) {
    mergeCookies(state, newCookies);
  }

  // Pendant le questionnaire, le jeton initial doit être conservé.
  const returnedToken =
    response.headers.get("x-token") || result.token;

  if (!preserveToken && returnedToken) {
    state.token = returnedToken;
  }

  const twoFactor =
    response.headers.get("2fa-token") ||
    response.headers.get("x-2fa-token");

  if (twoFactor) {
    state.twoFactorToken = twoFactor;
  }

  if (!response.ok) {
    throw new Error(
      result.message ||
      `Erreur HTTP ${response.status} depuis ÉcoleDirecte.`
    );
  }

  return result;
}

/* =========================================================
   COMPTES
========================================================= */

function decodeBase64(s) {
  try {
    return Buffer.from(s || "", "base64").toString("utf8");
  } catch {
    return "";
  }
}

function accountSafe(a) {
  return {
    id: String(a.id),
    prenom: a.prenom || "",
    nom: a.nom || "",
    nomEtablissement: a.nomEtablissement || "",
    main: !!a.main,
    typeCompte: a.typeCompte || "E",
    anneeScolaireCourante: a.anneeScolaireCourante || "",
    profile: {
      classe: {
        libelle: a.profile?.classe?.libelle || ""
      }
    }
  };
}

function finishAccount(result, state) {
  if (result.code !== 200 || !result.token) {
    throw new Error(
      result.message ||
      `Connexion refusée (code ${result.code}).`
    );
  }

  const accounts = result.data?.accounts || [];

  if (!accounts.length) {
    throw new Error("ÉcoleDirecte n'a retourné aucun compte.");
  }

  const account =
    accounts.find(x => x.main) || accounts[0];

  return {
    ...state,
    stage: "connected",
    token: result.token,
    account: accountSafe(account),
    accountId: String(account.id),
    expiresAt: Date.now() + 8 * 60 * 60 * 1000
  };
}

/* =========================================================
   CONNEXION INITIALE
========================================================= */

async function beginLogin(username, password) {
  // 1. Récupération du GTK et des cookies initiaux.
  const bootstrap = await fetch(
    `${API}/v3/login.awp?gtk=1&v=${VERSION}`,
    {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        "Accept": "application/json, text/plain, */*"
      },
      cache: "no-store"
    }
  );

  if (!bootstrap.ok) {
    throw new Error(
      `Échec de l'initialisation ÉcoleDirecte (HTTP ${bootstrap.status}).`
    );
  }

  const setCookies = cookieHeader(bootstrap.headers);

  const gtkCookie = setCookies.find(
    x => /^GTK=/i.test(x)
  );

  if (!gtkCookie) {
    throw new Error(
      "ÉcoleDirecte n'a pas transmis le cookie GTK. Vérifie la version API ou réessaie plus tard."
    );
  }

  let gtk;

  try {
    gtk = decodeURIComponent(gtkCookie.slice(4));
  } catch {
    gtk = gtkCookie.slice(4);
  }

  const state = {
    gtk,
    cookie: setCookies.join("; "),
    username,
    password,
    expiresAt: Date.now() + 15 * 60 * 1000
  };

  // 2. Première connexion.
  const result = await edRequest(
    "/v3/login.awp",
    {
      identifiant: username,
      motdepasse: password,
      isRelogin: false,
      uuid: ""
    },
    state,
    "post",
    false,
    false,
    false
  );

  // 3. Vérification éventuelle.
  if (result.code === 250) {
    if (result.data?.totp === true) {
      throw new Error(
        "ÉcoleDirecte demande un code temporaire TOTP, qui n'est pas encore pris en charge par cette version de Nova."
      );
    }

    if (!result.token) {
      throw new Error(
        "Vérification demandée, mais jeton temporaire absent."
      );
    }

    state.token = result.token;
    state.stage = "pending";

    return {
      state,
      response: {
        stage: "challenge"
      }
    };
  }

  // 4. Connexion directe sans questionnaire.
  const connected = finishAccount(result, state);

  delete connected.password;
  delete connected.username;

  return {
    state: connected,
    response: {
      stage: "connected",
      account: connected.account
    }
  };
}

/* =========================================================
   QUESTION DE SÉCURITÉ
========================================================= */

async function getChallenge(state) {
  const result = await edRequest(
    "/v3/connexion/doubleauth.awp",
    {},
    state,
    "get",
    true,
    true,
    true
  );

  if (result.code !== 200 || !result.data) {
    throw new Error(
      result.message ||
      "Question de sécurité indisponible."
    );
  }

  const question = decodeBase64(result.data.question);

  const propositions =
    (result.data.propositions || []).map(decodeBase64);

  if (!question || !propositions.length) {
    throw new Error("Questionnaire reçu incomplet.");
  }

  // Conserver les propositions encodées pour envoyer la valeur exacte.
  state.propositions = result.data.propositions;

  return {
    question,
    propositions
  };
}

/* =========================================================
   VALIDATION ET RECONNEXION
========================================================= */

async function submitAnswer(state, index) {
  if (
    !Number.isInteger(index) ||
    !state.propositions ||
    !state.propositions[index]
  ) {
    throw new Error("Sélection de réponse invalide.");
  }

  // 1. Envoi de la réponse au questionnaire.
  const validation = await edRequest(
    "/v3/connexion/doubleauth.awp",
    {
      choix: state.propositions[index]
    },
    state,
    "post",
    true,
    true,
    true
  );

  if (
    validation.code !== 200 ||
    !validation.data?.cn ||
    !validation.data?.cv
  ) {
    throw new Error(
      validation.message ||
      "ÉcoleDirecte n'a pas accepté la réponse."
    );
  }

  // 2. Deuxième login avec les données cn/cv.
  // L'ancien X-Token et l'ancien 2FA-Token ne sont pas envoyés.
  // Le GTK et les cookies initiaux restent présents.
  const login = await edRequest(
    "/v3/login.awp",
    {
      identifiant: state.username,
      motdepasse: state.password,
      isReLogin: false,
      uuid: "",
      fa: [
        {
          cn: validation.data.cn,
          cv: validation.data.cv
        }
      ]
    },
    state,
    "post",
    false,
    false,
    false
  );

  if (login.code === 505) {
    throw new Error(
      `ÉcoleDirecte a refusé la reconnexion après le questionnaire (code 505) : ${login.message || "message non fourni"}. La réponse de validation était présente (cn/cv), mais le serveur a refusé le second login. Vérifie la version API ${VERSION} et réessaie plus tard. Aucun identifiant, mot de passe, cookie ou jeton n'est affiché.`
    );
  }

  const connected = finishAccount(login, state);

  delete connected.password;
  delete connected.username;
  delete connected.propositions;

  connected.expiresAt =
    Date.now() + 8 * 60 * 60 * 1000;

  return connected;
}

/* =========================================================
   OUTILS
========================================================= */

function validId(id) {
  if (!/^\d+$/.test(String(id || ""))) {
    throw new Error("Identifiant de compte invalide.");
  }

  return String(id);
}

/* =========================================================
   DONNÉES SCOLAIRES
========================================================= */

async function schoolData(state, module, options = {}) {
  const id = validId(state.accountId);
  const year =
    state.account?.anneeScolaireCourante || "";

  const routes = {
    home: `/v3/eleves/${id}/timeline.awp`,
    edt: `/v3/E/${id}/emploidutemps.awp`,
    homework: `/v3/Eleves/${id}/cahierdetexte.awp`,
    notes: `/v3/eleves/${id}/notes.awp`,
    school: `/v3/eleves/${id}/viescolaire.awp`,
    books: `/v3/Eleves/${id}/manuelsNumeriques.awp`,
    forms: `/v3/edforms.awp`,
    cloud: `/v3/cloud/E/${id}.awp`
  };

  if (module === "messages") {
    const yearMessages =
      String(options.year || year || "");

    const path =
      `/v3/eleves/${id}/messages.awp?force=false&typeRecuperation=received&idClasseur=0&orderBy=date&order=desc&query=&onlyRead=&page=0&itemsPerPage=100&getAll=0`;

    const result = await edRequest(
      path,
      {
        anneeMessages: yearMessages
      },
      state,
      "get"
    );

    if (result.code !== 200) {
      throw new Error(
        result.message ||
        `Messagerie indisponible (code ${result.code}).`
      );
    }

    return result.data;
  }

  if (module === "message") {
    const messageId = validId(options.messageId);

    const path =
      `/v3/eleves/${id}/messages/${messageId}.awp?mode=destinataire`;

    const result = await edRequest(
      path,
      {
        anneeMessages: String(options.year || year || "")
      },
      state,
      "get"
    );

    if (result.code !== 200) {
      throw new Error(
        result.message ||
        `Message indisponible (code ${result.code}).`
      );
    }

    return result.data;
  }

  if (module === "cloud") {
    const folder =
      typeof options.folder === "string"
        ? options.folder
        : "";

    if (folder.length > 1500 || /[\r\n]/.test(folder)) {
      throw new Error("Chemin Cloud invalide.");
    }

    const query = folder
      ? `?idfolder=${encodeURIComponent(folder)}`
      : "";

    const result = await edRequest(
      `${routes.cloud}${query}`,
      {
        profondeur: 100
      },
      state,
      "get"
    );

    if (result.code !== 200) {
      throw new Error(
        result.message ||
        `Cloud indisponible (code ${result.code}).`
      );
    }

    return result.data;
  }

  if (!routes[module]) {
    throw new Error(
      "Cette rubrique n'est pas encore intégrée à l'API Nova."
    );
  }

  let data = {};

  if (module === "edt") {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(options.start || "") ||
      !/^\d{4}-\d{2}-\d{2}$/.test(options.end || "")
    ) {
      throw new Error(
        "Période de l'emploi du temps invalide."
      );
    }

    data = {
      dateDebut: options.start,
      dateFin: options.end,
      avecTrous: false
    };
  } else if (module === "forms") {
    data = {
      anneeForms: String(options.year || year || ""),
      typeEntity: "E",
      idEntity: Number(id)
    };
  } else if (module === "notes") {
    data = {
      anneeScolaire: String(options.year || "")
    };
  }

  const result = await edRequest(
    routes[module],
    data,
    state,
    "get"
  );

  if (result.code !== 200) {
    throw new Error(
      result.message ||
      `Échec de récupération (code ${result.code}).`
    );
  }

  if (module === "forms") {
    let surveys = null;

    try {
      const surveyResult = await edRequest(
        "/v3/rdt/sondages.awp",
        {},
        state,
        "get"
      );

      if (surveyResult.code === 200) {
        surveys = surveyResult.data;
      }
    } catch {
      // Les sondages peuvent ne pas être activés.
    }

    return {
      forms: result.data,
      surveys
    };
  }

  return result.data;
}

/* =========================================================
   TÉLÉCHARGEMENT CLOUD
========================================================= */

async function downloadCloudFile(state, fileId) {
  validId(state.accountId);

  if (
    typeof fileId !== "string" ||
    !fileId ||
    fileId.length > 1500 ||
    /[\r\n]/.test(fileId)
  ) {
    throw new Error("Identifiant du fichier invalide.");
  }

  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": USER_AGENT,
    "Accept": "*/*",
    "X-Token": state.token
  };

  if (state.gtk) {
    headers["X-Gtk"] = state.gtk;
  }

  if (state.twoFactorToken) {
    headers["2FA-Token"] = state.twoFactorToken;
  }

  if (state.cookie) {
    headers.Cookie = state.cookie;
  }

  const url =
    `${API}/v3/telechargement.awp?leTypeDeFichier=CLOUD&fichierId=${encodeURIComponent(fileId)}&verbe=get&v=${VERSION}`;

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: encode({
      forceDownload: 0
    }),
    cache: "no-store"
  });

  const bytes = Buffer.from(
    await response.arrayBuffer()
  );

  const type =
    response.headers.get("content-type") ||
    "application/octet-stream";

  const rotatedToken =
    response.headers.get("x-token");

  if (rotatedToken) {
    state.token = rotatedToken;
  }

  if (!response.ok || type.includes("application/json")) {
    let message =
      `Téléchargement impossible (HTTP ${response.status}).`;

    try {
      const json = JSON.parse(bytes.toString("utf8"));
      message = json.message || message;
    } catch {}

    throw new Error(message);
  }

  const disposition =
    response.headers.get("content-disposition") || "";

  const match = disposition.match(
    /filename\*=UTF-8''([^;]+)|filename="?([^;"]+)/i
  );

  const filename = match
    ? decodeURIComponent(match[1] || match[2])
    : "fichier-cloud";

  return {
    bytes,
    contentType: type,
    filename
  };
}

/* =========================================================
   ROUTEUR VERCEL
========================================================= */

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée."
    });
  }

  const origin = req.headers.origin;
  const host =
    req.headers["x-forwarded-host"] ||
    req.headers.host;

  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return res.status(403).json({
          error: "Origine refusée."
        });
      }
    } catch {
      return res.status(403).json({
        error: "Origine invalide."
      });
    }
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body)
        : (req.body || {});

    /* ÉTAT DE SESSION */

    if (body.action === "status") {
      const state = readSession(req);

      if (state?.stage === "connected") {
        return res.status(200).json({
          connected: true,
          account: state.account
        });
      }

      return res.status(200).json({
        connected: false
      });
    }

    /* CONNEXION */

    if (body.action === "login") {
      if (
        typeof body.username !== "string" ||
        !body.username.trim() ||
        typeof body.password !== "string" ||
        !body.password
      ) {
        throw new Error(
          "Saisis ton identifiant et ton mot de passe."
        );
      }

      const result = await beginLogin(
        body.username.trim(),
        body.password
      );

      setSession(res, result.state);

      return res.status(200).json(result.response);
    }

    /* QUESTION DE SÉCURITÉ */

    if (body.action === "challenge") {
      const state = readSession(req);

      if (!state || state.stage !== "pending") {
        throw new Error(
          "La vérification a expiré. Recommence la connexion."
        );
      }

      const result = await getChallenge(state);

      setSession(res, state);

      return res.status(200).json(result);
    }

    /* RÉPONSE AU QUESTIONNAIRE */

    if (body.action === "answer") {
      const state = readSession(req);

      if (!state || state.stage !== "pending") {
        throw new Error(
          "La vérification a expiré. Recommence la connexion."
        );
      }

      const connected = await submitAnswer(
        state,
        Number(body.choiceIndex)
      );

      setSession(res, connected);

      return res.status(200).json({
        stage: "connected",
        account: connected.account
      });
    }

    /* DONNÉES SCOLAIRES */

    if (body.action === "data") {
      const state = readSession(req);

      if (!state || state.stage !== "connected") {
        throw new Error(
          "Session absente ou expirée. Reconnecte-toi."
        );
      }

      const data = await schoolData(
        state,
        body.module,
        body.options || {}
      );

      setSession(res, state);

      return res.status(200).json({
        data
      });
    }

    /* TÉLÉCHARGEMENT CLOUD */

    if (body.action === "downloadCloud") {
      const state = readSession(req);

      if (!state || state.stage !== "connected") {
        throw new Error(
          "Session absente ou expirée. Reconnecte-toi."
        );
      }

      const file = await downloadCloudFile(
        state,
        body.fileId
      );

      setSession(res, state);

      const safeName = String(
        file.filename || "fichier-cloud"
      ).replace(/[\r\n"]/g, "_");

      res.setHeader(
        "Content-Type",
        file.contentType
      );

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeName}"`
      );

      return res.status(200).send(file.bytes);
    }

    /* DÉCONNEXION */

    if (body.action === "logout") {
      clearSession(res);

      return res.status(200).json({
        success: true
      });
    }

    return res.status(400).json({
      error: "Action inconnue."
    });

  } catch (error) {
    return res.status(400).json({
      error: error.message || "Erreur inconnue."
    });
  }
};
