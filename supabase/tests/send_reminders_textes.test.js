// T11-26 (EP-19, ADR-77) : les textes des rappels lus dans textes.json donnent exactement ceux de l'ancien objet T (fr, ar, en).
// Les valeurs attendues viennent de l'ancien code de index.ts (v36.3), exécuté avant la sortie des textes. Lancer : node supabase/tests/send_reminders_textes.test.js
const fs = require("fs"), path = require("path"), assert = require("assert"), { stripTypeScriptTypes } = require("module");
const dir = path.join(__dirname, "..", "functions", "send-reminders");
const TEXTES = JSON.parse(fs.readFileSync(path.join(dir, "textes.json"), "utf8"));
const src = fs.readFileSync(path.join(dir, "index.ts"), "utf8");
const code = stripTypeScriptTypes("type Child={name:string;done:number;total:number;pending:number;family?:string|null};\n" + src.slice(src.indexOf("type Textes"), src.indexOf("function iconKey"))) + "\nreturn T;";
const T = new Function("TEXTES", code)(TEXTES);
const EXPECTED = {"fr":{"childTitle":"C'est l'heure de tes routines","childBody":["Encore 1 à faire. Ta plante t'attend !","Encore 12 à faire. Ta plante t'attend !"],"parentTitle":"Routines du jour","line":["Léa : 2/5","Famille X · Léa : 2/5 (3 à valider)"],"join":", ","kidLine":"Noé : encore 4","routineTitle":["C'est l'heure pour Noé !","Noé, c'est l'heure !","C'est l'heure !"]},"ar":{"childTitle":"حان وقت أنشطتنا","childBody":["بقي 1 لننجزه. نبتتنا تنتظرنا!","بقي 12 لننجزه. نبتتنا تنتظرنا!"],"parentTitle":"أنشطة اليوم","line":["Léa: 2/5","Famille X · Léa: 2/5 (3 بانتظار التأكيد)"],"join":"، ","kidLine":"Noé: بقي 4","routineTitle":["حان الوقت لـ Noé!","Noé، حان الوقت!","حان الوقت!"]},"en":{"childTitle":"Time for your routines","childBody":["1 still to do. Your plant is waiting for you!","12 still to do. Your plant is waiting for you!"],"parentTitle":"Today's routines","line":["Léa: 2/5","Famille X · Léa: 2/5 (3 to approve)"],"join":", ","kidLine":"Noé: 4 to do","routineTitle":["Time for Noé!","Noé, it's time!","It's time!"]}};
for (const lg of ["fr", "ar", "en"]) {
  const t = T[lg];
  assert.deepStrictEqual({ childTitle: t.childTitle, childBody: [1, 12].map(t.childBody), parentTitle: t.parentTitle,
    line: [{ name: "Léa", done: 2, total: 5, pending: 0 }, { name: "Léa", done: 2, total: 5, pending: 3, family: "Famille X" }].map(t.line),
    join: t.join, kidLine: t.kidLine({ name: "Noé", left: 4 }),
    routineTitle: [["here", false, "Noé"], ["device", true, "Noé"], ["device", false, "Noé"]].map(x => t.routineTitle(...x)) }, EXPECTED[lg], lg);
}
// un nom contenant une variable n'est pas remplacé deux fois
assert.strictEqual(T.fr.kidLine({ name: "{n}", left: 4 }), "{n} : encore 4");
console.log("OK : textes des rappels identiques (fr, ar, en)");
