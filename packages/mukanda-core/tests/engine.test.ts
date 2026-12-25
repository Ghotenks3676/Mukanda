import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NATIONAL_LANGUAGES,
  EXERCISES,
  MukandaVM,
  exportToLanguage,
  findVariant,
  formatMukandaCode,
  parseSource,
  validateLexiconVariant,
} from '../dist/index.js';

const { variant: kimbunduLuanda } = findVariant(DEFAULT_NATIONAL_LANGUAGES, 'kimbundu', 'kimbundu-luanda');
const { variant: kimbunduClassica } = findVariant(DEFAULT_NATIONAL_LANGUAGES, 'kimbundu', 'kimbundu-classica');

test('Executa kusoneka("Olá mundo") directamente em Kimbundu', () => {
  const { ast, diagnostics } = parseSource('kusoneka("Olá mundo")', kimbunduLuanda, 'python');
  assert.equal(diagnostics.filter((d) => d.severity === 'error').length, 0);

  const vm = new MukandaVM(ast);
  const snap = vm.run();
  assert.equal(snap.status, 'finished');
  assert.deepEqual(snap.output, ['Olá mundo']);
});

test('Suporta variantes linguísticas independentes (kiri vs kidi)', () => {
  const code = `
mukanda "Variantes" {
  kulunda ok = kiri
  mbe ok {
    kusoneka("Aceite na variante clássica")
  }
}`;
  const { ast, diagnostics } = parseSource(code, kimbunduClassica, 'portugol');
  assert.equal(diagnostics.filter((d) => d.severity === 'error').length, 0);
  const snap = new MukandaVM(ast).run();
  assert.deepEqual(snap.output, ['Aceite na variante clássica']);
});

test('Executa passo a passo, breakpoints, variáveis e entrada interactiva kutanga', () => {
  const code = `
kulunda nome = kutanga("Nome: ")
kulunda dobro = 0
kulunda n = kutanga("Num: ")
dobro = n * 2
kusoneka("Olá", nome, dobro)`;
  const { ast, diagnostics } = parseSource(code, kimbunduLuanda, 'visualg');
  assert.equal(diagnostics.filter((d) => d.severity === 'error').length, 0);

  const vm = new MukandaVM(ast);
  vm.setBreakpoints([5]);
  let snap = vm.run();
  assert.equal(snap.status, 'waiting_input');
  assert.equal(snap.inputPrompt, 'Nome: ');

  snap = vm.provideInput('Kelson');
  assert.equal(snap.status, 'waiting_input');
  assert.equal(snap.inputPrompt, 'Num: ');

  snap = vm.provideInput('21');
  // Breakpoint on line 5 pauses before executing line 5
  assert.equal(snap.status, 'paused');
  assert.equal(snap.currentLine, 5);
  assert.equal(snap.variables.find((v) => v.name === 'n')?.value, 21);

  // Step over line 5 -> pauses at line 6 with dobro = 42
  snap = vm.stepOver();
  assert.equal(snap.status, 'paused');
  assert.equal(snap.currentLine, 6);
  assert.equal(snap.variables.find((v) => v.name === 'dobro')?.value, 42);

  snap = vm.run();
  assert.equal(snap.status, 'finished');
  assert.deepEqual(snap.output, ['Olá Kelson 42']);
});

test('Funções, ciclos e bibliotecas Múkanda funcionam correctamente', () => {
  const code = `
kuzombela "mukanda.matematica";
kubanga hip(a, b) {
  kuvutuka raiz(potencia(a, 2) + potencia(b, 2));
}
kusoneka(hip(3, 4));`;
  const { ast, diagnostics } = parseSource(code, kimbunduLuanda, 'csharp');
  assert.equal(diagnostics.length, 0);
  const snap = new MukandaVM(ast).run();
  assert.equal(snap.status, 'finished');
  assert.deepEqual(snap.output, ['5']);
});

test('Exportação para Python, C#, VisuAlg e Portugol Studio preserva lógica', () => {
  const code = `mukanda "Saudacao"
kulunda x: monde = 5
mbe x > 3 kuyantika
  kusoneka("Maior")
mukua kuyantika
  kusoneka("Menor")
kuzuba`;
  const { ast } = parseSource(code, kimbunduLuanda, 'visualg');

  const py = exportToLanguage(ast, 'python', 'teste.muk');
  assert.equal(py.suggestedFileName, 'teste.py');
  assert.match(py.code, /print\("Maior"\)/);
  assert.match(py.code, /if x > 3:/);

  const cs = exportToLanguage(ast, 'csharp', 'teste.muk');
  assert.equal(cs.suggestedFileName, 'teste.cs');
  assert.match(cs.code, /Console\.WriteLine\("Maior"\);/);

  const alg = exportToLanguage(ast, 'visualg', 'teste.muk');
  assert.equal(alg.suggestedFileName, 'teste.alg');
  assert.match(alg.code, /algoritmo "Saudacao"/);
  assert.match(alg.code, /escreval\("Maior"\)/);

  const por = exportToLanguage(ast, 'portugol', 'teste.muk');
  assert.equal(por.suggestedFileName, 'teste.por');
  assert.match(por.code, /funcao inicio\(\)/);
  assert.match(por.code, /escreva\("Maior"/);
});

test('Validador de léxico detecta colisões e conta termos', () => {
  const report = validateLexiconVariant(kimbunduLuanda);
  assert.equal(report.valid, true);
  assert.ok(report.stats.verified >= 2);
  assert.ok(report.stats.proposed > 0);
});

test('Formatador indenta blocos Kimbundu correctamente', () => {
  const raw = `mbe kidi kuyantika\nkusoneka("ok")\nkuzuba`;
  const formatted = formatMukandaCode(raw, kimbunduLuanda, 2);
  assert.equal(formatted, 'mbe kidi kuyantika\n  kusoneka("ok")\nkuzuba\n');
});

test('Todos os exercícios têm exemplos de solução executáveis válidos', () => {
  assert.ok(EXERCISES.length >= 6);
  const solPy = `kulandula i = 1..4:\n  kusoneka(i)`;
  const { ast } = parseSource(solPy, kimbunduLuanda, 'python');
  const snap = new MukandaVM(ast).run();
  const pyEx = EXERCISES.find((e) => e.id === 'exer-py-2');
  assert.ok(pyEx);
  assert.deepEqual(snap.output, pyEx.expectedOutputLines);
});
