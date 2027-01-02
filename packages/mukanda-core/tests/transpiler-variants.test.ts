import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NATIONAL_LANGUAGES,
  MukandaVM,
  exportToLanguage,
  findVariant,
  parseSource,
} from '../dist/index.js';
import type { NationalLanguageVariant } from '../dist/index.js';

const { variant: kimbunduLuanda } = findVariant(
  DEFAULT_NATIONAL_LANGUAGES,
  'kimbundu',
  'kimbundu-luanda'
);
const { variant: kimbunduClassica } = findVariant(
  DEFAULT_NATIONAL_LANGUAGES,
  'kimbundu',
  'kimbundu-classica'
);

// Custom variant with distinct keywords/aliases to ensure zero hardcoded Kimbundu leaks
const customVariant: NationalLanguageVariant = {
  id: 'umbundu-custom-test',
  name: 'Umbundu Teste',
  region: 'Huambo',
  orthographyNote: 'Variante sintética para testes automatizados.',
  terms: kimbunduLuanda.terms.map((t) => {
    switch (t.concept) {
      case 'START':
        return { ...t, keyword: 'fetika', aliases: [] };
      case 'END':
        return { ...t, keyword: 'malisa', aliases: [] };
      case 'FOR':
        return { ...t, keyword: 'okuimba', aliases: [] };
      case 'IMPORT':
        return { ...t, keyword: 'neha', aliases: [] };
      case 'TRUE':
        return { ...t, keyword: 'ocili', aliases: ['ehe'] };
      case 'FALSE':
        return { ...t, keyword: 'uhembi', aliases: ['sio'] };
      case 'TYPE_NUM':
        return { ...t, keyword: 'etendelo', aliases: [] };
      case 'TYPE_TEXT':
        return { ...t, keyword: 'ondaka', aliases: [] };
      case 'TYPE_BOOL':
        return { ...t, keyword: 'ocikolo', aliases: [] };
      default:
        return { ...t };
    }
  }),
};

test('MukandaVM usa palavras-chave da variante activa em coerceInput, E_FOR_TYPES e E_LIB_NOT_LOADED', () => {
  // 1. coerceInput (via InputStmt com tipo declarado) reconhece TRUE/FALSE e aliases da variante
  const boolCode = `
kulunda ok: ocikolo = uhembi
kutanga(ok)
kusoneka(ok)`;
  const { ast: boolAst, diagnostics: boolDiags } = parseSource(boolCode, customVariant, 'visualg');
  assert.equal(boolDiags.filter((d) => d.severity === 'error').length, 0);

  const vm1 = new MukandaVM(boolAst, [], customVariant);
  let snap1 = vm1.run();
  assert.equal(snap1.status, 'waiting_input');
  snap1 = vm1.provideInput('  OCILI  ');
  assert.equal(snap1.status, 'finished');
  assert.deepEqual(snap1.output, ['verdadeiro']);

  const vm2 = new MukandaVM(boolAst, [], customVariant);
  vm2.run();
  const snap2 = vm2.provideInput('sio');
  assert.equal(snap2.status, 'finished');
  assert.deepEqual(snap2.output, ['falso']);

  // 2. E_FOR_TYPES usa a palavra-chave FOR da variante personalizada (okuimba)
  const forCode = `
okuimba i = "a".."b" fetika
  kusoneka(i)
malisa`;
  const { ast: forAst } = parseSource(forCode, customVariant, 'visualg');
  const forSnap = new MukandaVM(forAst, [], customVariant).run();
  assert.equal(forSnap.status, 'error');
  assert.equal(forSnap.error?.code, 'E_FOR_TYPES');
  assert.ok(
    forSnap.error?.message.includes('okuimba') || forSnap.error?.suggestion.includes('okuimba'),
    `Esperava "okuimba" no diagnóstico: ${JSON.stringify(forSnap.error)}`
  );
  assert.ok(!forSnap.error?.message.includes('kulandula'));

  // 3. E_LIB_NOT_LOADED usa a palavra-chave IMPORT da variante personalizada (neha)
  const libCode = `kusoneka(raiz(9))`;
  const { ast: libAst } = parseSource(libCode, customVariant, 'python');
  const libSnap = new MukandaVM(libAst, [], customVariant).run();
  assert.equal(libSnap.status, 'error');
  assert.equal(libSnap.error?.code, 'E_LIB_NOT_LOADED');
  assert.ok(
    libSnap.error?.suggestion.includes('neha'),
    `Esperava "neha" no diagnóstico: ${JSON.stringify(libSnap.error)}`
  );
  assert.ok(!libSnap.error?.suggestion.includes('kuzombela'));
});

test('Parser usa palavras-chave da variante activa em erros de tipo e bloco', () => {
  // E_TYPE_UNKNOWN deve sugerir tipos da variante personalizada
  const typeRes = parseSource('kulunda x: tipo_invalido = 5', customVariant, 'visualg');
  const typeErr = typeRes.diagnostics.find((d) => d.code === 'E_TYPE_UNKNOWN');
  assert.ok(typeErr, 'Esperava erro E_TYPE_UNKNOWN');
  assert.ok(typeErr.suggestion.includes('etendelo'));
  assert.ok(typeErr.suggestion.includes('ondaka'));
  assert.ok(typeErr.suggestion.includes('ocikolo'));
  assert.ok(!typeErr.suggestion.includes('monde'));

  // E_PY_BLOCK_STYLE deve referir START/END da variante clássica (kubantika / kuzuba)
  const pyRes = parseSource('mbe 1 == 1 kubantika\n  kusoneka("ok")\nkuzuba', kimbunduClassica, 'python');
  const blockErr = pyRes.diagnostics.find((d) => d.code === 'E_PY_BLOCK_STYLE');
  assert.ok(blockErr, 'Esperava erro E_PY_BLOCK_STYLE');
  assert.ok(blockErr.message.includes('kubantika') || blockErr.suggestion.includes('kubantika'));
});

test('transpiler C#: acentos, palavras reservadas, for negativo/shadowing/passo 0, retorno misto e listas LINQ', () => {
  const code = `
mukanda "class"
kulunda i = 0
kubanga média(valor) {
  mbe valor > 0 {
    kuvutuka valor * 2
  }
  kuvutuka
}
kulunda nums = [3, 1, 2]
kulunda ord = ordenar_lista(nums)
kulunda inv = inverter_lista(ord)
kulandula i = 10..1 : -2 {
  kusoneka(média(i))
}
kulandula j = 1..5 : 0 {
  kusoneka(j)
}`;
  const { ast } = parseSource(code, kimbunduLuanda, 'portugol');
  const res = exportToLanguage(ast, 'csharp', 'teste.muk');
  const cs = res.code;

  // Sanitização de namespace (evita colisão com palavra reservada `class`) e função acentuada consistente
  assert.match(cs, /namespace\s+(classNs|@class)/);
  assert.match(cs, /static\s+dynamic\s+media\(/);
  assert.match(cs, /media\(i\)/);

  // Retorno misto convertido para return null;
  assert.ok(cs.includes('return null;'), 'Esperava return null; para evitar CS0126/CS0161');

  // For negativo com >=
  assert.match(cs, /i\s*>=\s*1/);
  // For sem shadowing de `i` já declarado
  assert.ok(!/for\s*\(\s*int\s+i\s*=/.test(cs), 'Não deve redeclarar int i quando já declarado');

  // Aviso para passo 0
  assert.ok(
    res.warnings.some((w) => w.includes('0')),
    `Esperava aviso sobre passo 0: ${JSON.stringify(res.warnings)}`
  );

  // Listas LINQ com .ToList()
  assert.ok(cs.includes('.OrderBy(') && cs.includes('.ToList()'));
  assert.ok(cs.includes('.Reverse().ToList()') || cs.includes('.Reverse()'));
});

test('transpiler Portugol: inferência de retorno/parâmetros, listas tipadas, texto, for dinâmico e avisos', () => {
  const code = `
kuzombela "mukanda.matematica"
kuzombela "mukanda.texto"

kubanga dobro(n) {
  kuvutuka n * 2
}

kubanga raiz_q(x) {
  kuvutuka raiz(x)
}

kubanga info(idade) {
  kusoneka("Idade: " + idade)
  kuvutuka idade + 1
}

kubanga pega(lista, idx) {
  kuvutuka lista[idx]
}

kulunda notas = [10, 15, 20]
kulunda s = substituir_texto("ola mundo", "mundo", "Angola")
kulunda tem = contem_texto(s, "Angola")
kulunda entrada = "x" + kutanga("Diga: ")
kulunda p = 2
kulandula i = 10..1 : -2 {
  mbe i == 6 {
    kuenda
  }
  kusoneka(i)
}
kulandula k = 1..5 : p {
  kusoneka(k)
}`;
  const { ast } = parseSource(code, kimbunduLuanda, 'portugol');
  const res = exportToLanguage(ast, 'portugol', 'teste.muk');
  const por = res.code;

  // Retorno inferido (não cadeia)
  assert.match(por, /funcao\s+(inteiro|real)\s+dobro\((inteiro|real)\s+n\)/);
  assert.match(por, /funcao\s+real\s+raiz_q\(real\s+x\)/);

  // Prioridade numérica em info(idade) apesar de "Idade: " + idade
  assert.match(por, /funcao\s+(inteiro|real)\s+info\((inteiro|real)\s+idade\)/);

  // Índice de vetor como inteiro
  assert.match(por, /funcao\s+\w+\s+pega\([^)]*inteiro\s+idx\)/);

  // Vetor tipado como inteiro (não cadeia)
  assert.match(por, /inteiro\s+notas\[3\]\s*=\s*\{\s*10,\s*15,\s*20\s*\}/);

  // Texto builtins
  assert.ok(por.includes('txt.substituir('));
  assert.ok(por.includes('txt.posicao_texto('));

  // For negativo sem -= -2
  assert.match(por, /i\s*>=\s*1;\s*i\s*-=\s*2/);
  // For dinâmico usa variável auxiliar __passo
  assert.match(por, /inteiro\s+__passo\d+\s*=\s*p/);

  // Avisos para Continue e Input em expressão
  assert.ok(
    res.warnings.some((w) => /continue|prosseguir|kuenda/i.test(w)),
    `Esperava aviso para Continue: ${JSON.stringify(res.warnings)}`
  );
  assert.ok(
    res.warnings.some((w) => /entrada|leia/i.test(w)),
    `Esperava aviso para Input em expressão: ${JSON.stringify(res.warnings)}`
  );
});

test('transpiler VisuAlg: variáveis em For reutilizado, warnOnce e avisos Continue/Return', () => {
  const code = `
kulandula i = 1..3 kuyantika
  kusoneka(i)
kuzuba
kulandula i = 1..3 kuyantika
  kulunda extra: monde = i * 2
  mbe extra == 4 kuyantika
    kuenda
  kuzuba
  mbe extra == 6 kuyantika
    kuenda
  kuzuba
  kusoneka(extra)
kuzuba
kubanga f() kuyantika
  kuvutuka 1
kuzuba`;
  const { ast } = parseSource(code, kimbunduLuanda, 'visualg');
  const res = exportToLanguage(ast, 'visualg', 'teste.muk');
  const alg = res.code;

  // Variável `extra` declarada dentro do segundo `para i` deve constar na secção var
  assert.match(alg, /var[\s\S]*extra\s*:\s*(inteiro|real)/i);

  // Sem avisos duplicados
  assert.equal(new Set(res.warnings).size, res.warnings.length, `Avisos duplicados: ${JSON.stringify(res.warnings)}`);

  // Avisos para Continue e Return
  assert.ok(
    res.warnings.some((w) => /continue|prosseguir|kuenda/i.test(w)),
    `Esperava aviso de Continue: ${JSON.stringify(res.warnings)}`
  );
  assert.ok(
    res.warnings.some((w) => /retorn|return|funç/i.test(w)),
    `Esperava aviso de Return/função: ${JSON.stringify(res.warnings)}`
  );
});

test('Precedência Binary: (a + b) * c preservada nos 4 alvos', () => {
  const code = `
kulunda a = 2
kulunda b = 3
kulunda c = 4
kulunda r = (a + b) * c
kulunda d = a - (b - c)
kusoneka(r, d)`;
  const { ast } = parseSource(code, kimbunduLuanda, 'python');

  for (const lang of ['python', 'csharp', 'visualg', 'portugol'] as const) {
    const { code: out } = exportToLanguage(ast, lang, 'prec.muk');
    assert.ok(
      out.includes('(a + b) * c'),
      `(${lang}) não preservou parênteses em (a + b) * c:\n${out}`
    );
    assert.ok(
      out.includes('a - (b - c)'),
      `(${lang}) não preservou parênteses em a - (b - c):\n${out}`
    );
  }
});
