const mults = [0.9, 1.0, 1.6];
const skills = [0, 25, 50, 75, 100];
const trials = 100000;

function successChance(skillVal, mult, armorScore) {
  const factorExito = Math.max(0.02, Math.min(0.99, 1 - (armorScore / 200)));
  const skillFactor = (skillVal) / (skillVal + 50);
  return Math.min(0.9, Math.max(0.02, skillFactor * mult * factorExito));
}

for (const mult of mults) {
  console.log(`\nClass multiplier: ${mult}`);
  for (const s of skills) {
    const sc = successChance(s, mult, 0);
    let ok = 0;
    for (let i=0;i<trials;i++) if (Math.random() < sc) ok++;
    console.log(` skill ${s.toString().padStart(3)} => chance ${ (sc*100).toFixed(2)}%  empirical ${(ok/trials*100).toFixed(2)}%`);
  }
}
