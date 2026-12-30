
const BASE = "https://api.ecoledirecte.com";
const VERSION = "4.75.0";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

function encodeData(data) {
  return "data=" + encodeURIComponent(JSON.stringify(data || {}));
}

async function api(path, data, options = {}) {
  const {
    verb = "get",
    token,
    gtk
  } = options;

  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    "User-Agent": UA
  };

  if (token) headers["X-Token"] = token;
  if (gtk) headers["X-Gtk"] = gtk;

  const response = await fetch(
    `${BASE}${path}?verbe=${verb}&v=${VERSION}`,
    {
      method: "POST",
      headers,
      body: encodeData(data)
    }
  );

  const result = await response.json();

  return result;
}

async function getGTK() {
  const response = await fetch(
    `${BASE}/v3/login.awp?gtk=1&v=${VERSION}`,
    {
      headers: { "User-Agent": UA }
    }
  );

  let cookies = [];

  if (typeof response.headers.getSetCookie === "function") {
    cookies = response.headers.getSetCookie();
  } else {
    cookies = [response.headers.get("set-cookie") || ""];
  }

  const cookie = cookies.find(c => /GTK=/i.test(c));
  const match = cookie?.match(/GTK=([^;]+)/i);

  if (!match) {
    throw new Error("Impossible de récupérer le cookie GTK.");
  }

  return decodeURIComponent(match[1]);
}

function decode64(value) {
  return Buffer.from(value, "base64").toString("utf8");
}

function checkInput(value, max = 10000) {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= max;
}

async function startLogin(username, password) {
  const gtk = await getGTK();

  const result = await api(
    "/v3/login.awp",
    {
      identifiant: username,
      motdepasse: password,
      isRelogin: false,
      uuid: ""
    },
    { verb: "post", gtk }
  );

  if (result.code === 250) {
    if (!result.token) {
      throw new Error("Le questionnaire a été demandé, mais le jeton manque.");
    }

    return {
      stage: "challenge",
      token: result.token,
      gtk
    };
  }

  if (result.code !== 200 || !result.token) {
    throw new Error(result.message || "Connexion refusée.");
  }

  return {
    stage: "connected",
    token: result.token,
    accounts: result.data?.accounts || []
  };
}

async function getChallenge(token) {
  const result = await api(
    "/v3/connexion/doubleauth.awp",
    {},
    { verb: "get", token }
  );

  if (result.code !== 200 || !result.data) {
    throw new Error(result.message || "Questionnaire indisponible.");
  }

  const question = decode64(result.data.question || "");
  const propositions = result.data.propositions || [];

  if (!question || !propositions.length) {
    throw new Error("Le questionnaire reçu est incomplet.");
  }

  return {
    question,
    propositions: propositions.map((value, index) => ({
      id: index,
      label: decode64(value),
      encoded: value
    }))
  };
}

async function answerChallenge(token, choice) {
  if (!checkInput(choice, 5000)) {
    throw new Error("Réponse invalide.");
  }

  const result = await api(
    "/v3/connexion/doubleauth.awp",
    { choix: choice },
    { verb: "post", token }
  );

  if (result.code !== 200 ||
      !result.data?.cn ||
      !result.data?.cv) {
    throw new Error(
      result.message || "Réponse refusée par ÉcoleDirecte."
    );
  }

  return {
    cn: result.data.cn,
    cv: result.data.cv
  };
}

async function finishLogin(username, password, gtk, fa) {
  const result = await api(
    "/v3/login.awp",
    {
      identifiant: username,
      motdepasse: password,
      isRelogin: false,
      uuid: "",
      fa: [fa]
    },
    { verb: "post", gtk }
  );

  if (result.code !== 200 || !result.token) {
    throw new Error(
      result.message || "La validation finale a échoué."
    );
  }

  return {
    stage: "connected",
    token: result.token,
    accounts: result.data?.accounts || []
  };
}

function validId(id) {
  if (!/^\d+$/.test(String(id))) {
    throw new Error("Identifiant de compte invalide.");
  }

  return String(id);
}

async function getSchoolData(action, token, accountId, date) {
  const id = validId(accountId);

  const routes = {
    home: `/v3/eleves/${id}/timeline.awp`,
    edt: `/v3/E/${id}/emploidutemps.awp`,
    homework: `/v3/Eleves/${id}/cahierdetexte.awp`,
    notes: `/v3/eleves/${id}/notes.awp`,
    school: `/v3/eleves/${id}/viescolaire.awp`,
    books: `/v3/Eleves/${id}/manuelsNumeriques.awp`
  };

  if (!routes[action]) {
    throw new Error("Rubrique inconnue.");
  }

  let data = {};

  if (action === "edt") {
    if (
      !date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date.start) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date.end)
    ) {
      throw new Error("Dates invalides.");
    }

    data = {
      dateDebut: date.start,
      dateFin: date.end,
      avecTrous: false
    };
  }

  const result = await api(
    routes[action],
    data,
    { verb: "get", token }
  );

  if (result.code !== 200) {
    throw new Error(result.message || "Erreur de récupération.");
  }

  return result.data;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée."
    });
  }

  try {
    const body = req.body || {};
    let result;

    switch (body.action) {

      case "login":
        if (
          !checkInput(body.username, 200) ||
          !checkInput(body.password, 500)
        ) {
          throw new Error("Identifiants invalides.");
        }

        result = await startLogin(
          body.username,
          body.password
        );
        break;

      case "challenge":
        if (!checkInput(body.token)) {
          throw new Error("Session de vérification absente.");
        }

        result = await getChallenge(body.token);
        break;

      case "answer":
        if (
          !checkInput(body.token) ||
          !checkInput(body.choice, 5000)
        ) {
          throw new Error("Réponse invalide.");
        }

        result = await answerChallenge(
          body.token,
          body.choice
        );
        break;

      case "finish":
        if (
          !checkInput(body.username, 200) ||
          !checkInput(body.password, 500) ||
          !checkInput(body.gtk, 5000) ||
          !checkInput(body.cn, 5000) ||
          !checkInput(body.cv, 5000)
        ) {
          throw new Error("Informations de validation manquantes.");
        }

        result = await finishLogin(
          body.username,
          body.password,
          body.gtk,
          { cn: body.cn, cv: body.cv }
        );
        break;

      case "data":
        if (
          !checkInput(body.token) ||
          !body.accountId
        ) {
          throw new Error("Session invalide.");
        }

        result = await getSchoolData(
          body.module,
          body.token,
          body.accountId,
          body.date
        );
        break;

      default:
        return res.status(400).json({
          error: "Action inconnue."
        });
    }

    return res.status(200).json(result);

  } catch (error) {
    return res.status(400).json({
      error: error.message || "Erreur inconnue."
    });
  }
};
