import type { ProgrammingLanguageId } from './types.js';

export type DifficultyLevel = 'iniciante' | 'intermedio' | 'avancado';

export interface CodeExample {
  id: string;
  title: string;
  difficulty: DifficultyLevel;
  description: string;
  recommendedLang: ProgrammingLanguageId;
  dependencies?: string[];
  code: string;
}

export interface TutorialLesson {
  id: string;
  title: string;
  difficulty: DifficultyLevel;
  durationMin: number;
  summary: string;
  steps: {
    heading: string;
    body: string;
    codeSnippet?: string;
  }[];
}

export interface ProgrammingExercise {
  id: string;
  title: string;
  difficulty: DifficultyLevel;
  prompt: string;
  hint: string;
  starterCode: string;
  inputs?: string[];
  expectedOutputLines: string[];
}

export interface DictionaryTermEntry {
  term: string;
  category: string;
  definition: string;
  kimbunduKeyword?: string;
  example: string;
}

export interface ErrorGuideEntry {
  code: string;
  title: string;
  cause: string;
  howToFix: string;
  badExample: string;
  goodExample: string;
}

export const CODE_EXAMPLES: CodeExample[] = [
  {
    id: 'ex-hello',
    title: 'Olá Mundo em Kimbundu',
    difficulty: 'iniciante',
    description: 'O primeiro programa na Kisonéku usando a instrução kusoneka.',
    recommendedLang: 'python',
    code: `mukanda "OlaMundo"
kusoneka("Olá mundo! Bem-vindo à Kisonéku.")
kusoneka("Programar em língua nacional é real.")`,
  },
  {
    id: 'ex-input-calc',
    title: 'Soma interactiva com entrada de dados',
    difficulty: 'iniciante',
    description: 'Lê dois números do utilizador com kutanga e apresenta a soma.',
    recommendedLang: 'visualg',
    code: `mukanda "SomaSimples"
kuyantika
  kulunda a: monde = kutanga("Primeiro número: ")
  kulunda b: monde = kutanga("Segundo número: ")
  kulunda total: monde = a + b
  kusoneka("A soma é:", total)
kuzuba`,
  },
  {
    id: 'ex-condicional',
    title: 'Classificação de notas escolares',
    difficulty: 'iniciante',
    description: 'Estrutura condicional com mbe, kusola e mukua.',
    recommendedLang: 'portugol',
    code: `mukanda "NotasEscolares"
kulunda nota: monde = 15

mbe nota >= 14 kuyantika
  kusoneka("Aprovado com distinção!")
kusola nota >= 10 kuyantika
  kusoneka("Aprovado.")
mukua kuyantika
  kusoneka("Precisa de recuperação.")
kuzuba`,
  },
  {
    id: 'ex-ciclo-tabuada',
    title: 'Tabuada com ciclo repetitivo',
    difficulty: 'intermedio',
    description: 'Usa kulandula para gerar a tabuada de multiplicação de um número.',
    recommendedLang: 'csharp',
    code: `mukanda "Tabuada"
kulunda base: monde = 7
kusoneka("Tabuada do", base)

kulandula i = 1..10 kuyantika
  kusoneka(base, "x", i, "=", base * i)
kuzuba`,
  },
  {
    id: 'ex-funcoes-math',
    title: 'Funções e Biblioteca Matemática',
    difficulty: 'avancado',
    description: 'Define uma função com kubanga/kuvutuka e usa mukanda.matematica.',
    recommendedLang: 'python',
    dependencies: ['mukanda.matematica'],
    code: `mukanda "Hipotenusa"
kuzombela "mukanda.matematica"

kubanga hipotenusa(catetoA, catetoB) kuyantika
  kulunda somaQuadrados = potencia(catetoA, 2) + potencia(catetoB, 2)
  kuvutuka raiz(somaQuadrados)
kuzuba

kulunda h = hipotenusa(3, 4)
kusoneka("Hipotenusa do triângulo 3-4:", h)`,
  },
];

export const TUTORIALS: TutorialLesson[] = [
  {
    id: 'tut-1',
    title: '1. Escrever e executar o primeiro programa',
    difficulty: 'iniciante',
    durationMin: 5,
    summary: 'Aprenda a mostrar mensagens na consola e a compreender como a Kisonéku separa língua nacional e linguagem alvo.',
    steps: [
      {
        heading: 'A instrução de escrita (kusoneka)',
        body: 'Em Kimbundu, "kusoneka" significa escrever ou traçar. Na Kisonéku, escreve kusoneka("...") para apresentar qualquer texto ou cálculo na consola, independentemente de o projecto estar configurado para Python, C#, VisuAlg ou Portugol Studio.',
        codeSnippet: 'kusoneka("Múkanda — Kisonéku IDE")',
      },
      {
        heading: 'Execução directa vs Exportação',
        body: 'Quando prime Executar, o motor Múkanda corre o seu código imediatamente. Quando quiser obter o ficheiro convencional (.py, .cs, .alg ou .por), use Exportar para pré-visualizar e guardar sem perder o seu ficheiro .muk original.',
      },
    ],
  },
  {
    id: 'tut-2',
    title: '2. Guardar valores em variáveis e ler do teclado',
    difficulty: 'iniciante',
    durationMin: 8,
    summary: 'Declare variáveis com kulunda, constantes com kima e peça dados ao utilizador com kutanga.',
    steps: [
      {
        heading: 'Declarar variáveis com kulunda',
        body: '"Kulunda" significa guardar ou conservar. Use kulunda para criar um espaço com nome onde guardar números, textos ou valores lógicos.',
        codeSnippet: 'kulunda cidade = "Benguela"\nkulunda ano = 2026\nkusoneka(cidade, ano)',
      },
      {
        heading: 'Ler dados com kutanga',
        body: 'Pode usar kulunda nome = kutanga("Qual é o seu nome? ") para pausar o programa, receber o texto na consola e continuar a execução.',
        codeSnippet: 'kulunda nome = kutanga("Seu nome: ")\nkusoneka("Olá,", nome)',
      },
    ],
  },
  {
    id: 'tut-3',
    title: '3. Tomar decisões com mbe e mukua',
    difficulty: 'intermedio',
    durationMin: 10,
    summary: 'Controle o fluxo do programa avaliando condições verdadeiras (kidi) ou falsas (kana).',
    steps: [
      {
        heading: 'Condições simples e compostas',
        body: 'Use mbe para testar uma condição. Se precisar de alternativas, encadeie kusola (senão se) e mukua (caso contrário). Feche sempre o bloco com kuzuba ou chavetas {}.',
        codeSnippet: 'kulunda idade = 20\nmbe idade >= 18 kuyantika\n  kusoneka("Maior de idade")\nmukua kuyantika\n  kusoneka("Menor de idade")\nkuzuba',
      },
    ],
  },
  {
    id: 'tut-4',
    title: '4. Ciclos, listas e depuração passo a passo',
    difficulty: 'avancado',
    durationMin: 12,
    summary: 'Automatize repetições com kulandula e ekiba, e inspeccione variáveis linha a linha no Depurador.',
    steps: [
      {
        heading: 'Ciclo definido com kulandula',
        body: 'Para repetir um bloco com um contador, escreva kulandula i = 1..5 kuyantika ... kuzuba.',
        codeSnippet: 'kulandula i = 1..5 kuyantika\n  kusoneka("Passo:", i)\nkuzuba',
      },
      {
        heading: 'Usar pontos de paragem (breakpoints)',
        body: 'Clique à esquerda de qualquer número de linha no editor para activar um ponto de paragem vermelho e prima Passo seguinte para observar as variáveis mudarem em tempo real.',
      },
    ],
  },
];

export const EXERCISES: ProgrammingExercise[] = [
  {
    id: 'exer-1',
    title: 'Saudação Angolana',
    difficulty: 'iniciante',
    prompt: 'Escreva um programa que imprima exactamente duas linhas:\n1) Olá Angola\n2) Kisonéku activa',
    hint: 'Use duas chamadas a kusoneka("...").',
    starterCode: `mukanda "Exercicio1"
# Escreva aqui as duas instruções kusoneka
`,
    expectedOutputLines: ['Olá Angola', 'Kisonéku activa'],
  },
  {
    id: 'exer-2',
    title: 'Dobro de um número',
    difficulty: 'iniciante',
    prompt: 'Leia um número com kutanga e imprima apenas o seu dobro.',
    hint: 'Exemplo: kulunda n = kutanga("Número: ") seguido de kusoneka(n * 2).',
    starterCode: `mukanda "Dobro"
kulunda n = kutanga("Número: ")
`,
    inputs: ['15'],
    expectedOutputLines: ['30'],
  },
  {
    id: 'exer-3',
    title: 'Contagem de 1 a 4',
    difficulty: 'intermedio',
    prompt: 'Use um ciclo kulandula para imprimir os números 1, 2, 3 e 4, um por linha.',
    hint: 'kulandula i = 1..4 kuyantika\n  kusoneka(i)\nkuzuba',
    starterCode: `mukanda "Contagem"
`,
    expectedOutputLines: ['1', '2', '3', '4'],
  },
  {
    id: 'exer-4',
    title: 'Função Quadrado',
    difficulty: 'avancado',
    prompt: 'Crie uma função chamada quadrado(x) com kubanga/kuvutuka e imprima o quadrado de 9 (81).',
    hint: 'kubanga quadrado(x) kuyantika\n  kuvutuka x * x\nkuzuba\nkusoneka(quadrado(9))',
    starterCode: `mukanda "FuncQuadrado"
`,
    expectedOutputLines: ['81'],
  },
];

export const PROGRAMMING_DICTIONARY: DictionaryTermEntry[] = [
  {
    term: 'Algoritmo',
    category: 'Fundamentos',
    definition: 'Sequência finita e ordenada de passos lógicos para resolver um problema.',
    kimbunduKeyword: 'mukanda',
    example: 'mukanda "CalculoMedia"',
  },
  {
    term: 'Variável',
    category: 'Memória',
    definition: 'Espaço identificado na memória cujo valor pode ser alterado durante a execução.',
    kimbunduKeyword: 'kulunda',
    example: 'kulunda pontos = 10',
  },
  {
    term: 'Constante',
    category: 'Memória',
    definition: 'Valor fixo atribuído uma única vez que não pode ser modificado depois.',
    kimbunduKeyword: 'kima',
    example: 'kima TAXA = 0.14',
  },
  {
    term: 'Entrada / Saída (I/O)',
    category: 'Interacção',
    definition: 'Comunicação entre o programa e o utilizador através de leitura (entrada) e escrita (saída).',
    kimbunduKeyword: 'kutanga / kusoneka',
    example: 'kulunda x = kutanga("Valor: ")\nkusoneka(x)',
  },
  {
    term: 'Condicional',
    category: 'Fluxo',
    definition: 'Estrutura que escolhe um caminho de execução consoante uma expressão lógica.',
    kimbunduKeyword: 'mbe / kusola / mukua',
    example: 'mbe x > 0 kuyantika kusoneka("Positivo") kuzuba',
  },
  {
    term: 'Ciclo (Loop)',
    category: 'Fluxo',
    definition: 'Bloco repetido automaticamente enquanto uma condição se mantiver ou ao longo de um intervalo.',
    kimbunduKeyword: 'ekiba / kulandula',
    example: 'kulandula i = 1..5 kuyantika kusoneka(i) kuzuba',
  },
  {
    term: 'Função',
    category: 'Modularidade',
    definition: 'Subprograma reutilizável que recebe parâmetros e pode devolver um resultado.',
    kimbunduKeyword: 'kubanga / kuvutuka',
    example: 'kubanga dobro(n) kuyantika kuvutuka n * 2 kuzuba',
  },
  {
    term: 'Depuração (Debug)',
    category: 'Ferramentas',
    definition: 'Processo de executar o código passo a passo e inspeccionar variáveis para encontrar erros.',
    example: 'Activar breakpoint na margem e usar Passo seguinte',
  },
];

export const ERROR_GUIDE: ErrorGuideEntry[] = [
  {
    code: 'E_BLOCK_CLOSE',
    title: 'Bloco aberto sem encerramento',
    cause: 'Abriu um bloco com kuyantika ou "{" mas esqueceu-se de fechar com kuzuba ou "}".',
    howToFix: 'Conte quantos kuyantika existem no ficheiro e garanta que cada um tem o seu kuzuba.',
    badExample: 'mbe x > 5 kuyantika\n  kusoneka(x)',
    goodExample: 'mbe x > 5 kuyantika\n  kusoneka(x)\nkuzuba',
  },
  {
    code: 'E_UNDEF_VAR',
    title: 'Variável usada antes de ser definida',
    cause: 'Tentou ler ou mostrar uma variável cujo nome ainda não recebeu valor ou foi escrito com erro ortográfico.',
    howToFix: 'Declare a variável com kulunda antes de a utilizar e confirme maiúsculas/minúsculas.',
    badExample: 'kusoneka(total)',
    goodExample: 'kulunda total = 0\nkusoneka(total)',
  },
  {
    code: 'E_DIV_ZERO',
    title: 'Divisão por zero',
    cause: 'O divisor de "/" ou "%" avaliou para 0 durante a execução.',
    howToFix: 'Proteja a divisão com uma condição mbe divisor != 0.',
    badExample: 'kusoneka(10 / 0)',
    goodExample: 'mbe d != 0 kuyantika\n  kusoneka(10 / d)\nkuzuba',
  },
  {
    code: 'E_CONST_REASSIGN',
    title: 'Tentativa de alterar uma constante',
    cause: 'Declarou um identificador com kima (constante) e depois tentou atribuir-lhe outro valor.',
    howToFix: 'Altere a declaração para kulunda se precisar de modificar o valor.',
    badExample: 'kima PI = 3.14\nPI = 3.1415',
    goodExample: 'kulunda pi = 3.14\npi = 3.1415',
  },
  {
    code: 'E_LIB_NOT_LOADED',
    title: 'Biblioteca necessária não carregada',
    cause: 'Chamou uma função de biblioteca (ex.: raiz, maiusculas) sem importar ou activar a biblioteca no projecto.',
    howToFix: 'Adicione kuzombela "mukanda.matematica" no topo ou active-a no Gestor de Bibliotecas.',
    badExample: 'kusoneka(raiz(25))',
    goodExample: 'kuzombela "mukanda.matematica"\nkusoneka(raiz(25))',
  },
];
