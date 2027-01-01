import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODE_EXAMPLES,
  validateForProfile,
  getTargetLanguageGrammar,
  exportToLanguage,
  formatMukandaCode,
  generateStarterCode,
  convertSourceToTarget,
  MukandaVM,
  DEFAULT_NATIONAL_LANGUAGES,
  findVariant,
} from '../dist/index.js';

const { variant: kimbunduLuanda } = findVariant(
  DEFAULT_NATIONAL_LANGUAGES,
  'kimbundu',
  'kimbundu-luanda'
);

test('Perfis de linguagem de destino existem para Python, C#, VisuAlg e Portugol Studio', () => {
  for (const lang of ['python', 'csharp', 'visualg', 'portugol'] as const) {
    const grammar = getTargetLanguageGrammar(lang);
    assert.equal(grammar.id, lang);
    assert.ok(grammar.nativeKeywords.length > 10);
    assert.ok(grammar.forbiddenConstructs.length > 0);
  }
});

test('Código Python válido passa em Python e é rejeitado em C#, VisuAlg e Portugol', () => {
  const pyCode = generateStarterCode('python', kimbunduLuanda);
  const pyRes = validateForProfile(pyCode, 'python', 'kimbundu', 'kimbundu-luanda');
  assert.equal(pyRes.diagnostics.filter((d) => d.severity === 'error').length, 0);

  for (const other of ['csharp', 'visualg', 'portugol'] as const) {
    const otherRes = validateForProfile(pyCode, other, 'kimbundu', 'kimbundu-luanda');
    const errs = otherRes.diagnostics.filter((d) => d.severity === 'error');
    assert.ok(errs.length > 0, `Código Python deveria ser rejeitado em ${other}`);
  }
});

test('Código C# válido passa em C# e é rejeitado em Python, VisuAlg e Portugol', () => {
  const csCode = generateStarterCode('csharp', kimbunduLuanda);
  const csRes = validateForProfile(csCode, 'csharp', 'kimbundu', 'kimbundu-luanda');
  assert.equal(csRes.diagnostics.filter((d) => d.severity === 'error').length, 0);

  for (const other of ['python', 'visualg'] as const) {
    const otherRes = validateForProfile(csCode, other, 'kimbundu', 'kimbundu-luanda');
    const errs = otherRes.diagnostics.filter((d) => d.severity === 'error');
    assert.ok(errs.length > 0, `Código C# deveria ser rejeitado em ${other}`);
  }
});

test('Código VisuAlg válido passa em VisuAlg e é rejeitado em Python, C# e Portugol', () => {
  const algCode = generateStarterCode('visualg', kimbunduLuanda);
  const algRes = validateForProfile(algCode, 'visualg', 'kimbundu', 'kimbundu-luanda');
  assert.equal(algRes.diagnostics.filter((d) => d.severity === 'error').length, 0);

  for (const other of ['python', 'csharp', 'portugol'] as const) {
    const otherRes = validateForProfile(algCode, other, 'kimbundu', 'kimbundu-luanda');
    const errs = otherRes.diagnostics.filter((d) => d.severity === 'error');
    assert.ok(errs.length > 0, `Código VisuAlg deveria ser rejeitado em ${other}`);
  }
});

test('Código Portugol Studio válido passa em Portugol e é rejeitado em Python, C# e VisuAlg', () => {
  const porCode = generateStarterCode('portugol', kimbunduLuanda);
  const porRes = validateForProfile(porCode, 'portugol', 'kimbundu', 'kimbundu-luanda');
  assert.equal(porRes.diagnostics.filter((d) => d.severity === 'error').length, 0);

  for (const other of ['python', 'csharp', 'visualg'] as const) {
    const otherRes = validateForProfile(porCode, other, 'kimbundu', 'kimbundu-luanda');
    const errs = otherRes.diagnostics.filter((d) => d.severity === 'error');
    assert.ok(errs.length > 0, `Código Portugol deveria ser rejeitado em ${other}`);
  }
});

test('Rejeita construções exclusivas de C# quando Python está seleccionado', () => {
  const code = `
namespace MeuProjeto
using System
kusoneka("Olá")
`;
  const res = validateForProfile(code, 'python', 'kimbundu', 'kimbundu-luanda');
  const codes = res.diagnostics.map((d) => d.code);
  assert.ok(codes.includes('CROSS_TARGET_CONSTRUCT'));
  const nsDiag = res.diagnostics.find((d) => d.message.includes('namespace'));
  assert.ok(nsDiag);
  assert.equal(nsDiag.line, 2);
  assert.ok(nsDiag.suggestion.length > 0);
});

test('Rejeita construções exclusivas de Python quando C# está seleccionado', () => {
  const code = `
def saudar():
    kusoneka("Olá")
`;
  const res = validateForProfile(code, 'csharp', 'kimbundu', 'kimbundu-luanda');
  const defDiag = res.diagnostics.find((d) => d.code === 'CROSS_TARGET_CONSTRUCT' && d.message.includes('def'));
  assert.ok(defDiag);
  assert.equal(defDiag.line, 2);
});

test('Rejeita construções de VisuAlg (algoritmo, fimse, <-) em Portugol Studio e Python', () => {
  const code = `
algoritmo "Teste"
x <- 10
fimse
`;
  const resPy = validateForProfile(code, 'python', 'kimbundu', 'kimbundu-luanda');
  assert.ok(resPy.diagnostics.some((d) => d.code === 'CROSS_TARGET_CONSTRUCT'));
  assert.ok(resPy.diagnostics.some((d) => d.code === 'VISUALG_ASSIGNMENT_IN_OTHER_TARGET'));

  const resPor = validateForProfile(code, 'portugol', 'kimbundu', 'kimbundu-luanda');
  assert.ok(resPor.diagnostics.some((d) => d.code === 'CROSS_TARGET_CONSTRUCT'));
  assert.ok(resPor.diagnostics.some((d) => d.code === 'VISUALG_ASSIGNMENT_IN_OTHER_TARGET'));
});

test('Ignora strings e comentários ao validar construções proibidas', () => {
  const code = `
# namespace using def algoritmo
kusoneka("namespace def algoritmo kidi")
`;
  const res = validateForProfile(code, 'python', 'kimbundu', 'kimbundu-luanda');
  const crossOrForeign = res.diagnostics.filter(
    (d) => d.code === 'CROSS_TARGET_CONSTRUCT' || d.code === 'FOREIGN_NATIONAL_KEYWORD'
  );
  assert.equal(crossOrForeign.length, 0);
});

test('Conversor AST converte programa Python para C#, VisuAlg e Portugol Studio válidos e executáveis', () => {
  const pyCode = generateStarterCode('python', kimbunduLuanda);
  for (const target of ['csharp', 'visualg', 'portugol'] as const) {
    const { converted, sourceLanguageDetected } = convertSourceToTarget(
      pyCode,
      target,
      kimbunduLuanda
    );
    assert.equal(sourceLanguageDetected, 'python');
    const val = validateForProfile(converted, target, 'kimbundu', 'kimbundu-luanda');
    assert.equal(
      val.diagnostics.filter((d) => d.severity === 'error').length,
      0,
      `Erros após conversão para ${target}: ${JSON.stringify(val.diagnostics)}`
    );
    assert.ok(val.program);
    const snap = new MukandaVM(val.program, []).run();
    assert.equal(snap.status, 'finished');
    assert.deepEqual(snap.output, [
      'Olá mundo! Bem-vindo à Kisonéku IDE.',
      'Excelente desempenho em Luanda',
    ]);
  }
});

test('Execução e exportação respeitam o perfil activo em todas as 4 linguagens', () => {
  for (const lang of ['python', 'csharp', 'visualg', 'portugol'] as const) {
    const code = generateStarterCode(lang, kimbunduLuanda);
    const val = validateForProfile(code, lang, 'kimbundu', 'kimbundu-luanda');
    assert.equal(val.diagnostics.filter((d) => d.severity === 'error').length, 0);
    assert.ok(val.program);
    const snap = new MukandaVM(val.program, []).run();
    assert.equal(snap.status, 'finished');
    assert.deepEqual(snap.output, [
      'Olá mundo! Bem-vindo à Kisonéku IDE.',
      'Excelente desempenho em Luanda',
    ]);

    const exported = exportToLanguage(val.program, lang);
    assert.equal(exported.targetLanguage, lang);
    assert.ok(exported.code.includes('Olá mundo! Bem-vindo à Kisonéku IDE.'));
  }
});

test('C# localizado em Kimbundu mantém estrutura fiel (.NET) e exporta para C# convencional', () => {
  const csProgram = `kuzombela "System";

mukanda "TesteNet"
{
  kubanga monde Hipotenusa(monde a, monde b)
  {
    monde soma = Math.Pow(a, 2) + Math.Pow(b, 2);
    kuvutuka Math.Sqrt(soma);
  }

  kizuelu cidade = "Luanda";
  kusoneka($"Cidade: {cidade}");
  kulandula (monde i = 1; i <= 3; i++)
  {
    kusoneka($"Passo {i}");
  }
  kusoneka(Hipotenusa(3, 4));
}`;
  const val = validateForProfile(csProgram, 'csharp', 'kimbundu', 'kimbundu-luanda');
  assert.equal(
    val.diagnostics.filter((d) => d.severity === 'error').length,
    0,
    `Erros inesperados em C# localizado: ${JSON.stringify(val.diagnostics)}`
  );
  assert.ok(val.program);
  const snap = new MukandaVM(val.program, ['mukanda.matematica']).run();
  assert.equal(snap.status, 'finished');
  assert.deepEqual(snap.output, ['Cidade: Luanda', 'Passo 1', 'Passo 2', 'Passo 3', '5']);

  const exported = exportToLanguage(val.program, 'csharp', 'teste.muk');
  assert.match(exported.code, /using System;/);
  assert.match(exported.code, /namespace TesteNet/);
  assert.match(exported.code, /Console\.WriteLine/);
});

test('Todos os exemplos da Área de Aprendizagem são válidos e executáveis nas suas linguagens', () => {
  for (const ex of CODE_EXAMPLES) {
    const val = validateForProfile(
      ex.code,
      ex.recommendedLang,
      'kimbundu',
      'kimbundu-luanda',
      ex.dependencies ?? []
    );
    assert.equal(
      val.diagnostics.filter((d) => d.severity === 'error').length,
      0,
      `Exemplo ${ex.id} (${ex.recommendedLang}) teve erros: ${JSON.stringify(val.diagnostics)}`
    );
    assert.ok(val.program);
    const vm = new MukandaVM(val.program, ex.dependencies ?? []);
    let snap = vm.run();
    let guard = 0;
    while (snap.status === 'waiting_input' && guard < 10) {
      snap = vm.provideInput('5');
      guard++;
    }
    assert.equal(snap.status, 'finished', `Exemplo ${ex.id} falhou na execução: ${snap.error?.message}`);
  }
});

test('Comparação com número negativo (a < -5) não é confundida com operador <- do VisuAlg', () => {
  const pyCode = 'x = -10\nmbe x < -5:\n  kusoneka("menor")\n';
  const pyVal = validateForProfile(pyCode, 'python', 'kimbundu', 'kimbundu-luanda');
  const assignErrs = pyVal.diagnostics.filter((d) => d.code === 'VISUALG_ASSIGNMENT_IN_OTHER_TARGET');
  assert.equal(assignErrs.length, 0);

  const vgCode = 'x <- 5\n';
  const pyBad = validateForProfile(vgCode, 'python', 'kimbundu', 'kimbundu-luanda');
  assert.ok(pyBad.diagnostics.some((d) => d.code === 'VISUALG_ASSIGNMENT_IN_OTHER_TARGET'));
});

test('Formatador ignora ":" e "{" dentro de strings e comentários', () => {
  const code = 'kusoneka("Nota: 20")\n# bloco {\nkusoneka("ok")\n';
  const formatted = formatMukandaCode(code, kimbunduLuanda, 2);
  const lines = formatted.trim().split('\n');
  assert.equal(lines[0], 'kusoneka("Nota: 20")');
  assert.equal(lines[1], '# bloco {');
  assert.equal(lines[2], 'kusoneka("ok")');
});
