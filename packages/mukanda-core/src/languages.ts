import type { LanguageProfile, LibraryDefinition, ProgrammingLanguageId } from './types.js';

export const LANGUAGE_PROFILES: Record<ProgrammingLanguageId, LanguageProfile> = {
  visualg: {
    id: 'visualg',
    name: 'VisuAlg',
    shortDesc: 'Pseudocódigo estruturado português para algoritmos introdutórios.',
    paradigm: 'Imperativo / Didáctico',
    capabilities: {
      dynamicTyping: false,
      requiresExplicitVarDecl: true,
      supportsFunctions: true,
      supportsLists: true,
      supportsBreakContinue: true,
      supportsImports: false,
      oneBasedIndexConvention: true,
      supportsStepDebugger: true,
      nativeExportExtension: '.alg',
    },
    runtimeNote:
      'Executado nativamente pelo motor Múkanda. A exportação gera ficheiros .alg compatíveis com o VisuAlg 3.0.',
  },
  portugol: {
    id: 'portugol',
    name: 'Portugol Studio',
    shortDesc: 'Linguagem pedagógica com blocos em chavetas e tipos explícitos.',
    paradigm: 'Imperativo Estruturado',
    capabilities: {
      dynamicTyping: false,
      requiresExplicitVarDecl: true,
      supportsFunctions: true,
      supportsLists: true,
      supportsBreakContinue: true,
      supportsImports: true,
      oneBasedIndexConvention: false,
      supportsStepDebugger: true,
      nativeExportExtension: '.por',
    },
    runtimeNote:
      'Executado nativamente pelo motor Múkanda. A exportação gera ficheiros .por estruturados com funcao inicio().',
  },
  python: {
    id: 'python',
    name: 'Python',
    shortDesc: 'Linguagem multiparadigma concisa com tipagem dinâmica.',
    paradigm: 'Imperativo / Funcional / Dinâmico',
    capabilities: {
      dynamicTyping: true,
      requiresExplicitVarDecl: false,
      supportsFunctions: true,
      supportsLists: true,
      supportsBreakContinue: true,
      supportsImports: true,
      oneBasedIndexConvention: false,
      supportsStepDebugger: true,
      nativeExportExtension: '.py',
    },
    runtimeNote:
      'Executado nativamente pelo motor Múkanda em qualquer plataforma (Windows e Android), sem exigir instalação externa de Python.',
  },
  csharp: {
    id: 'csharp',
    name: 'C#',
    shortDesc: 'Linguagem fortemente tipada da plataforma .NET.',
    paradigm: 'Estruturado / Orientado a Objectos (.NET)',
    capabilities: {
      dynamicTyping: false,
      requiresExplicitVarDecl: true,
      supportsFunctions: true,
      supportsLists: true,
      supportsBreakContinue: true,
      supportsImports: true,
      oneBasedIndexConvention: false,
      supportsStepDebugger: true,
      nativeExportExtension: '.cs',
    },
    runtimeNote:
      'Executado nativamente pelo motor Múkanda. No Windows com .NET SDK instalado, os programas exportados para .cs podem também ser validados com dotnet.',
  },
};

export const BUILTIN_LIBRARIES: LibraryDefinition[] = [
  {
    id: 'mukanda.matematica',
    name: 'Matemática (Múkanda)',
    description: 'Funções matemáticas essenciais: raiz quadrada, potência, arredondamento, trigonometria e aleatórios.',
    version: '1.0.0',
    functions: [
      { name: 'raiz', signature: 'raiz(x)', description: 'Calcula a raiz quadrada de x.', example: 'raiz(25)' },
      { name: 'potencia', signature: 'potencia(base, exp)', description: 'Eleva base ao expoente exp.', example: 'potencia(2, 8)' },
      { name: 'absoluto', signature: 'absoluto(x)', description: 'Retorna o valor absoluto de x.', example: 'absoluto(-12)' },
      { name: 'arredondar', signature: 'arredondar(x)', description: 'Arredonda x para o inteiro mais próximo.', example: 'arredondar(3.6)' },
      { name: 'minimo', signature: 'minimo(a, b)', description: 'Retorna o menor de dois números.', example: 'minimo(4, 9)' },
      { name: 'maximo', signature: 'maximo(a, b)', description: 'Retorna o maior de dois números.', example: 'maximo(4, 9)' },
      { name: 'aleatorio', signature: 'aleatorio(min, max)', description: 'Gera um inteiro pseudo-aleatório entre min e max.', example: 'aleatorio(1, 10)' },
    ],
    languageSupport: {
      visualg: 'parcial',
      portugol: 'total',
      python: 'total',
      csharp: 'total',
    },
  },
  {
    id: 'mukanda.texto',
    name: 'Texto (Múkanda)',
    description: 'Manipulação de cadeias de caracteres: comprimento, maiúsculas, minúsculas, pesquisa e recorte.',
    version: '1.0.0',
    functions: [
      { name: 'tamanho_texto', signature: 'tamanho_texto(s)', description: 'Devolve o número de caracteres do texto.', example: 'tamanho_texto("Luanda")' },
      { name: 'maiusculas', signature: 'maiusculas(s)', description: 'Converte o texto para letras maiúsculas.', example: 'maiusculas("angola")' },
      { name: 'minusculas', signature: 'minusculas(s)', description: 'Converte o texto para letras minúsculas.', example: 'minusculas("KIMBUNDU")' },
      { name: 'contem_texto', signature: 'contem_texto(s, sub)', description: 'Verifica se sub está contido em s.', example: 'contem_texto("Kisonéku", "néku")' },
      { name: 'substituir_texto', signature: 'substituir_texto(s, antigo, novo)', description: 'Substitui ocorrências de antigo por novo.', example: 'substituir_texto("Olá dia", "dia", "mundo")' },
    ],
    languageSupport: {
      visualg: 'parcial',
      portugol: 'total',
      python: 'total',
      csharp: 'total',
    },
  },
  {
    id: 'mukanda.listas',
    name: 'Listas (Múkanda)',
    description: 'Operações seguras sobre listas e colecções: contagem, adição, ordenação e inversão.',
    version: '1.0.0',
    functions: [
      { name: 'tamanho_lista', signature: 'tamanho_lista(lista)', description: 'Retorna a quantidade de elementos na lista.', example: 'tamanho_lista(notas)' },
      { name: 'adicionar_item', signature: 'adicionar_item(lista, valor)', description: 'Adiciona um elemento ao fim da lista.', example: 'adicionar_item(notas, 18)' },
      { name: 'ordenar_lista', signature: 'ordenar_lista(lista)', description: 'Devolve uma cópia ordenada da lista.', example: 'ordenar_lista(notas)' },
      { name: 'inverter_lista', signature: 'inverter_lista(lista)', description: 'Devolve uma cópia invertida da lista.', example: 'inverter_lista(notas)' },
    ],
    languageSupport: {
      visualg: 'emulado',
      portugol: 'parcial',
      python: 'total',
      csharp: 'total',
    },
  },
];

export function getLanguageProfile(id: ProgrammingLanguageId): LanguageProfile {
  return LANGUAGE_PROFILES[id];
}
