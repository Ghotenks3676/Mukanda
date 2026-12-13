import type {
  LexiconTerm,
  NationalLanguagePack,
  NationalLanguageVariant,
  SemanticConcept,
  ValidationStatus,
} from './types.js';

export const CONCEPT_DESCRIPTIONS: Record<
  SemanticConcept,
  { label: string; description: string }
> = {
  PROGRAM: { label: 'Programa', description: 'Identifica o cabeçalho do programa Múkanda.' },
  START: { label: 'Início de bloco', description: 'Marca o início de um bloco de instruções.' },
  END: { label: 'Fim de bloco', description: 'Marca o encerramento de um bloco de instruções.' },
  VAR: { label: 'Variável', description: 'Declara uma variável mutável em memória.' },
  CONST: { label: 'Constante', description: 'Declara um valor fixo que não pode ser alterado.' },
  OUTPUT: { label: 'Escrever / Mostrar', description: 'Apresenta texto ou valores na consola de saída.' },
  INPUT: { label: 'Ler / Entrada', description: 'Solicita dados ao utilizador através da consola.' },
  IF: { label: 'Condição (Se)', description: 'Executa um bloco apenas se a condição for verdadeira.' },
  ELIF: { label: 'Condição alternativa (Senão se)', description: 'Testa uma nova condição caso a anterior falhe.' },
  ELSE: { label: 'Caso contrário (Senão)', description: 'Executa quando nenhuma condição anterior é verdadeira.' },
  WHILE: { label: 'Enquanto', description: 'Repete um bloco enquanto a condição permanecer verdadeira.' },
  FOR: { label: 'Para / Repetir', description: 'Ciclo iterativo com intervalo numérico ou colecção.' },
  FUNC: { label: 'Função / Procedimento', description: 'Define um bloco reutilizável com parâmetros.' },
  RETURN: { label: 'Retornar', description: 'Devolve um resultado a partir de uma função.' },
  BREAK: { label: 'Interromper', description: 'Termina antecipadamente o ciclo actual.' },
  CONTINUE: { label: 'Prosseguir', description: 'Avança imediatamente para a iteração seguinte do ciclo.' },
  TRUE: { label: 'Verdadeiro', description: 'Valor lógico verdadeiro.' },
  FALSE: { label: 'Falso', description: 'Valor lógico falso.' },
  AND: { label: 'E lógico', description: 'Verdadeiro apenas quando ambas as expressões são verdadeiras.' },
  NOT: { label: 'Negação lógica', description: 'Inverte o valor lógico de uma expressão.' },
  IMPORT: { label: 'Importar biblioteca', description: 'Carrega funções de uma biblioteca no programa.' },
  TYPE_NUM: { label: 'Tipo numérico', description: 'Anotação de tipo para valores numéricos.' },
  TYPE_TEXT: { label: 'Tipo texto', description: 'Anotação de tipo para cadeias de caracteres.' },
  TYPE_BOOL: { label: 'Tipo lógico', description: 'Anotação de tipo para valores verdadeiro/falso.' },
};

const KIMBUNDU_LUANDA_TERMS: LexiconTerm[] = [
  {
    concept: 'OUTPUT',
    keyword: 'kusoneka',
    aliases: ['kudikiza'],
    meaningPt: 'Escrever, riscar, traçar (alias: mostrar)',
    grammaticalNote: 'Verbo transitivo no infinitivo (prefixo ku-).',
    validationStatus: 'verified',
    sourceNote: 'Referência explícita do Projecto Múkanda; atestado em dicionários Kimbundu-Português.',
    category: 'entrada_saida',
    example: 'kusoneka("Olá mundo")',
  },
  {
    concept: 'INPUT',
    keyword: 'kutanga',
    aliases: [],
    meaningPt: 'Ler, contar, enumerar',
    grammaticalNote: 'Verbo transitivo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Vocábulo atestado no léxico Kimbundu (ler/contar); mapeamento de entrada proposto para validação linguística.',
    category: 'entrada_saida',
    example: 'kutanga(nome)',
  },
  {
    concept: 'PROGRAM',
    keyword: 'mukanda',
    aliases: [],
    meaningPt: 'Carta, documento, livro',
    grammaticalNote: 'Substantivo.',
    validationStatus: 'verified',
    sourceNote: 'Nome institucional do ecossistema e vocábulo Kimbundu atestado para documento/escrito.',
    category: 'estrutura',
    example: 'mukanda "Saudacao"',
  },
  {
    concept: 'START',
    keyword: 'kuyantika',
    aliases: ['kubantika'],
    meaningPt: 'Começar, iniciar',
    grammaticalNote: 'Verbo no infinitivo; kubantika é variante dialectal registada.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no Arquivo Kimbundu / Assis Júnior; proposto para abertura de bloco.',
    category: 'estrutura',
    example: 'kuyantika',
  },
  {
    concept: 'END',
    keyword: 'kuzuba',
    aliases: [],
    meaningPt: 'Acabar, terminar, concluir',
    grammaticalNote: 'Verbo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em dicionários Kimbundu-Português; proposto para fecho de bloco.',
    category: 'estrutura',
    example: 'kuzuba',
  },
  {
    concept: 'VAR',
    keyword: 'kulunda',
    aliases: [],
    meaningPt: 'Guardar, conservar, reservar',
    grammaticalNote: 'Verbo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no léxico Kimbundu (guardar); proposto para declaração de variável.',
    category: 'dados',
    example: 'kulunda idade = 18',
  },
  {
    concept: 'CONST',
    keyword: 'kima',
    aliases: [],
    meaningPt: 'Coisa, objecto',
    grammaticalNote: 'Substantivo da classe nominal ki-.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no léxico Kimbundu; proposto para declaração de constante.',
    category: 'dados',
    example: 'kima PI = 3.14159',
  },
  {
    concept: 'IF',
    keyword: 'mbe',
    aliases: [],
    meaningPt: 'Se acaso, caso, pois',
    grammaticalNote: 'Partícula condicional/circunstancial.',
    validationStatus: 'proposed',
    sourceNote: 'Partícula registada no Arquivo Kimbundu; uso condicional em revisão linguística.',
    category: 'controlo',
    example: 'mbe nota >= 10 kuyantika ... kuzuba',
  },
  {
    concept: 'ELIF',
    keyword: 'kusola',
    aliases: ['kuisola'],
    meaningPt: 'Escolher, preferir',
    grammaticalNote: 'Verbo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em Assis Júnior; proposto para ramo condicional alternativo.',
    category: 'controlo',
    example: 'kusola nota >= 7',
  },
  {
    concept: 'ELSE',
    keyword: 'mukua',
    aliases: [],
    meaningPt: 'Outro, de outro modo',
    grammaticalNote: 'Forma pronominal/concordante (grafia sem acento para programação).',
    validationStatus: 'proposed',
    sourceNote: 'Derivado de múkua (outro) em dicionários Kimbundu; proposto para ramo senão.',
    category: 'controlo',
    example: 'mukua',
  },
  {
    concept: 'WHILE',
    keyword: 'ekiba',
    aliases: [],
    meaningPt: 'Enquanto, em vista disto',
    grammaticalNote: 'Forma aglutinada de "eki ba" para uso como identificador único.',
    validationStatus: 'proposed',
    sourceNote: 'Baseado na locução "eki ba" (enquanto) no Arquivo Kimbundu; aguarda validação ortográfica.',
    category: 'ciclos',
    example: 'ekiba contador < 5 kuyantika ... kuzuba',
  },
  {
    concept: 'FOR',
    keyword: 'kulandula',
    aliases: [],
    meaningPt: 'Repetir',
    grammaticalNote: 'Verbo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no léxico Kimbundu; proposto para ciclo iterativo.',
    category: 'ciclos',
    example: 'kulandula i = 1..5 kuyantika ... kuzuba',
  },
  {
    concept: 'FUNC',
    keyword: 'kubanga',
    aliases: [],
    meaningPt: 'Fazer, criar, fabricar',
    grammaticalNote: 'Verbo transitivo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em dicionários Kimbundu; proposto para definição de função.',
    category: 'funcoes',
    example: 'kubanga somar(a, b) kuyantika kuvutuka a + b kuzuba',
  },
  {
    concept: 'RETURN',
    keyword: 'kuvutuka',
    aliases: ['vutuka'],
    meaningPt: 'Voltar, regressar, retornar',
    grammaticalNote: 'Verbo no infinitivo (vutuka: forma imperativa).',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em dicionários Kimbundu; proposto para retorno de função.',
    category: 'funcoes',
    example: 'kuvutuka resultado',
  },
  {
    concept: 'BREAK',
    keyword: 'kusubula',
    aliases: [],
    meaningPt: 'Interromper, dar por acabado',
    grammaticalNote: 'Verbo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no Arquivo Kimbundu; proposto para interrupção de ciclo.',
    category: 'ciclos',
    example: 'kusubula',
  },
  {
    concept: 'CONTINUE',
    keyword: 'kuenda',
    aliases: ['kwenda'],
    meaningPt: 'Andar, caminhar, prosseguir',
    grammaticalNote: 'Verbo no infinitivo (kwenda: grafia alternativa).',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no léxico Kimbundu; proposto para continuar ciclo.',
    category: 'ciclos',
    example: 'kuenda',
  },
  {
    concept: 'TRUE',
    keyword: 'kidi',
    aliases: ['kiri', 'bhene'],
    meaningPt: 'Verdade, realmente (bhene: sim)',
    grammaticalNote: 'Termo de afirmação/verdade.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no Arquivo Kimbundu (kîdi / kîri); proposto para booleano verdadeiro.',
    category: 'logica',
    example: 'kulunda activo = kidi',
  },
  {
    concept: 'FALSE',
    keyword: 'kana',
    aliases: [],
    meaningPt: 'Não',
    grammaticalNote: 'Advérbio de negação.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em dicionários Kimbundu; proposto para booleano falso.',
    category: 'logica',
    example: 'kulunda concluido = kana',
  },
  {
    concept: 'AND',
    keyword: 'bumoxi',
    aliases: [],
    meaningPt: 'Junto, em conjunto',
    grammaticalNote: 'Advérbio/expressão locativa.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no léxico Kimbundu; também é sempre aceite o operador universal &&.',
    category: 'logica',
    example: 'mbe idade >= 18 bumoxi activo',
  },
  {
    concept: 'NOT',
    keyword: 'luua',
    aliases: [],
    meaningPt: 'Ainda não, não',
    grammaticalNote: 'Partícula negativa registada por Assis Júnior.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em Assis Júnior; também é sempre aceite o operador universal !.',
    category: 'logica',
    example: 'mbe luua terminado',
  },
  {
    concept: 'IMPORT',
    keyword: 'kuzombela',
    aliases: ['kubheka'],
    meaningPt: 'Importar, trazer, introduzir',
    grammaticalNote: 'Verbo no infinitivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no Arquivo Kimbundu; proposto para importação de bibliotecas.',
    category: 'modulos',
    example: 'kuzombela "mukanda.matematica"',
  },
  {
    concept: 'TYPE_NUM',
    keyword: 'monde',
    aliases: ['inteiro', 'real'],
    meaningPt: 'Quantidade',
    grammaticalNote: 'Substantivo registado em glossários Kimbundu.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado para "quantidade"; inteiro/real permanecem aceites como sinónimos técnicos.',
    category: 'dados',
    example: 'kulunda total: monde = 0',
  },
  {
    concept: 'TYPE_TEXT',
    keyword: 'kizuelu',
    aliases: ['kizwela', 'texto'],
    meaningPt: 'Palavra, expressão, fala',
    grammaticalNote: 'Substantivo derivado de kuzuela.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado em Assis Júnior; proposto para tipo textual.',
    category: 'dados',
    example: 'kulunda nome: kizuelu = "Múkanda"',
  },
  {
    concept: 'TYPE_BOOL',
    keyword: 'kifa',
    aliases: ['logico'],
    meaningPt: 'Qualidade, estado, tipo',
    grammaticalNote: 'Substantivo.',
    validationStatus: 'proposed',
    sourceNote: 'Atestado no léxico Kimbundu; proposto para tipo lógico até validação.',
    category: 'dados',
    example: 'kulunda valido: kifa = kidi',
  },
];

function cloneTerms(terms: LexiconTerm[]): LexiconTerm[] {
  return terms.map((t) => ({ ...t, aliases: [...t.aliases] }));
}

const KIMBUNDU_CLASSICA_TERMS: LexiconTerm[] = cloneTerms(KIMBUNDU_LUANDA_TERMS).map((term) => {
  if (term.concept === 'TRUE') {
    return { ...term, keyword: 'kiri', aliases: ['kidi', 'bhene'] };
  }
  if (term.concept === 'CONTINUE') {
    return { ...term, keyword: 'kwenda', aliases: ['kuenda'] };
  }
  if (term.concept === 'START') {
    return { ...term, keyword: 'kubantika', aliases: ['kuyantika', 'kiyatika'] };
  }
  if (term.concept === 'TYPE_TEXT') {
    return { ...term, keyword: 'kizwela', aliases: ['kizuelu', 'texto'] };
  }
  return term;
});

export const DEFAULT_NATIONAL_LANGUAGES: NationalLanguagePack[] = [
  {
    id: 'kimbundu',
    name: 'Kimbundu',
    isoCode: 'kmb',
    description:
      'Língua nacional angolana falada sobretudo em Luanda, Bengo, Cuanza Norte, Malanje e partes do Cuanza Sul.',
    variants: [
      {
        id: 'kimbundu-luanda',
        name: 'Kimbundu — Padrão Múkanda (Luanda)',
        region: 'Luanda / Cuanza Norte',
        orthographyNote:
          'Ortografia simplificada sem diacríticos obrigatórios para facilitar a escrita em teclados Windows e Android.',
        terms: KIMBUNDU_LUANDA_TERMS,
      },
      {
        id: 'kimbundu-classica',
        name: 'Kimbundu — Variante Tradicional (Malanje / Clássica)',
        region: 'Malanje / Grafia histórica',
        orthographyNote:
          'Prioriza grafias como kiri, kwenda e kubantika registadas em variantes regionais e literatura clássica.',
        terms: KIMBUNDU_CLASSICA_TERMS,
      },
    ],
  },
];

export function normalizeKeyword(word: string): string {
  return word.trim().toLowerCase();
}

export function buildKeywordMap(variant: NationalLanguageVariant): Map<string, SemanticConcept> {
  const map = new Map<string, SemanticConcept>();
  for (const term of variant.terms) {
    const primary = normalizeKeyword(term.keyword);
    if (primary) {
      map.set(primary, term.concept);
    }
    for (const alias of term.aliases) {
      const norm = normalizeKeyword(alias);
      if (norm && !map.has(norm)) {
        map.set(norm, term.concept);
      }
    }
  }
  return map;
}

export function getKeywordForConcept(
  variant: NationalLanguageVariant,
  concept: SemanticConcept
): string {
  const found = variant.terms.find((t) => t.concept === concept);
  return found?.keyword ?? concept.toLowerCase();
}

export interface LexiconValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    totalTerms: number;
    verified: number;
    proposed: number;
    custom: number;
  };
}

export function validateLexiconVariant(variant: NationalLanguageVariant): LexiconValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenWords = new Map<string, SemanticConcept>();

  let verified = 0;
  let proposed = 0;
  let custom = 0;

  for (const term of variant.terms) {
    if (term.validationStatus === 'verified') verified++;
    else if (term.validationStatus === 'proposed') proposed++;
    else custom++;

    const primary = normalizeKeyword(term.keyword);
    if (!primary) {
      errors.push(`O conceito ${term.concept} tem uma palavra-chave vazia.`);
      continue;
    }
    if (!/^[\p{L}_][\p{L}\p{N}_]*$/u.test(primary)) {
      errors.push(
        `A palavra-chave "${term.keyword}" (${term.concept}) contém espaços ou caracteres inválidos para identificador.`
      );
    }
    const existing = seenWords.get(primary);
    if (existing && existing !== term.concept) {
      errors.push(
        `Conflito de palavra-chave: "${term.keyword}" está atribuída a ${existing} e a ${term.concept}.`
      );
    } else {
      seenWords.set(primary, term.concept);
    }

    for (const alias of term.aliases) {
      const norm = normalizeKeyword(alias);
      if (!norm) continue;
      const aliasConflict = seenWords.get(norm);
      if (aliasConflict && aliasConflict !== term.concept) {
        warnings.push(
          `Sinónimo "${alias}" em ${term.concept} colide com ${aliasConflict}.`
        );
      } else {
        seenWords.set(norm, term.concept);
      }
    }
  }

  const requiredCore: SemanticConcept[] = ['OUTPUT', 'INPUT', 'VAR', 'IF', 'WHILE', 'START', 'END'];
  for (const req of requiredCore) {
    if (!variant.terms.some((t) => t.concept === req && t.keyword.trim().length > 0)) {
      errors.push(`Falta palavra-chave obrigatória para o conceito ${req}.`);
    }
  }

  if (proposed > 0) {
    warnings.push(
      `${proposed} termo(s) ainda estão marcados como "Proposto" e aguardam validação de um linguista ou do utilizador.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: {
      totalTerms: variant.terms.length,
      verified,
      proposed,
      custom,
    },
  };
}

export function findVariant(
  packs: NationalLanguagePack[],
  nationalLanguageId: string,
  variantId: string
): { pack: NationalLanguagePack; variant: NationalLanguageVariant } {
  const pack = packs.find((p) => p.id === nationalLanguageId) ?? packs[0];
  const variant = pack.variants.find((v) => v.id === variantId) ?? pack.variants[0];
  return { pack, variant };
}

export function updateTermValidation(
  pack: NationalLanguagePack,
  variantId: string,
  concept: SemanticConcept,
  status: ValidationStatus,
  updates?: Partial<Pick<LexiconTerm, 'keyword' | 'aliases' | 'meaningPt' | 'sourceNote'>>
): NationalLanguagePack {
  return {
    ...pack,
    variants: pack.variants.map((variant) => {
      if (variant.id !== variantId) return variant;
      return {
        ...variant,
        terms: variant.terms.map((term) => {
          if (term.concept !== concept) return term;
          return {
            ...term,
            ...updates,
            validationStatus: status,
          };
        }),
      };
    }),
  };
}

export function cloneVariantInPack(
  pack: NationalLanguagePack,
  sourceVariantId: string,
  newVariantId: string,
  newName: string,
  region: string
): NationalLanguagePack {
  const source = pack.variants.find((v) => v.id === sourceVariantId) ?? pack.variants[0];
  const cloned: NationalLanguageVariant = {
    id: newVariantId,
    name: newName,
    region,
    orthographyNote: `Variante derivada de "${source.name}".`,
    terms: cloneTerms(source.terms),
  };
  return {
    ...pack,
    variants: [...pack.variants, cloned],
  };
}
