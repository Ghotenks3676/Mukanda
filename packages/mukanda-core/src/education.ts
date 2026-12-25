import type { ProgrammingLanguageId } from './types.js';

export type DifficultyLevel = 'iniciante' | 'intermedio' | 'avancado';

export interface CodeExample {
  id: string;
  title: string;
  difficulty: DifficultyLevel;
  description: string;
  recommendedLang: ProgrammingLanguageId;
  category: 'fundamentos' | 'condicionais' | 'ciclos' | 'funcoes' | 'bibliotecas';
  dependencies?: string[];
  /** Executable code in the IDE profile syntax for `recommendedLang` */
  code: string;
  /** Real conventional code in the native target language (for side-by-side learning) */
  conventionalCode: string;
  keyConcepts: string[];
}

export interface TutorialCheckpoint {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TutorialStep {
  heading: string;
  objective: string;
  body: string;
  codeSnippet?: string;
  conventionalSnippet?: string;
  tip?: string;
  quiz?: TutorialCheckpoint;
}

export interface TutorialLesson {
  id: string;
  title: string;
  targetLanguage: ProgrammingLanguageId | 'all';
  difficulty: DifficultyLevel;
  durationMin: number;
  summary: string;
  steps: TutorialStep[];
}

export interface ProgrammingExercise {
  id: string;
  title: string;
  targetLanguage: ProgrammingLanguageId;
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
  syntaxByLang: Record<ProgrammingLanguageId, string>;
  example: string;
}

export interface ErrorGuideEntry {
  code: string;
  title: string;
  targetLanguage: ProgrammingLanguageId | 'all';
  cause: string;
  howToFix: string;
  badExample: string;
  goodExample: string;
}

export const CODE_EXAMPLES: CodeExample[] = [
  // ---- PYTHON ----
  {
    id: 'ex-py-hello',
    title: 'Olá Mundo e Variáveis',
    difficulty: 'iniciante',
    category: 'fundamentos',
    recommendedLang: 'python',
    description: 'Tipagem dinâmica, atribuição directa e saída em perfil Python (sem cabeçalho nem ponto e vírgula).',
    keyConcepts: ['print / kusoneka', 'tipagem dinâmica', 'comentários #'],
    code: `# Perfil Python — sem cabeçalho nem chavetas
cidade = "Luanda"
ano = 2026

kusoneka("Olá mundo! Bem-vindo à Kisonéku.")
kusoneka("Cidade:", cidade, "| Ano:", ano)`,
    conventionalCode: `# Python convencional
cidade = "Luanda"
ano = 2026

print("Olá mundo! Bem-vindo à Kisonéku.")
print("Cidade:", cidade, "| Ano:", ano)`,
  },
  {
    id: 'ex-py-cond',
    title: 'Classificação de Notas',
    difficulty: 'iniciante',
    category: 'condicionais',
    recommendedLang: 'python',
    description: 'Decisões com dois pontos ":" e indentação obrigatória (mbe / kusola / mukua).',
    keyConcepts: ['if / elif / else', 'indentação', 'operadores >='],
    code: `# Em Python, os blocos usam ":" e recuo
nota = 15

mbe nota >= 14:
  kusoneka("Aprovado com distinção!")
kusola nota >= 10:
  kusoneka("Aprovado.")
mukua:
  kusoneka("Precisa de recuperação.")`,
    conventionalCode: `# Python convencional
nota = 15

if nota >= 14:
    print("Aprovado com distinção!")
elif nota >= 10:
    print("Aprovado.")
else:
    print("Precisa de recuperação.")`,
  },
  {
    id: 'ex-py-func',
    title: 'Funções e Matemática',
    difficulty: 'avancado',
    category: 'bibliotecas',
    recommendedLang: 'python',
    dependencies: ['mukanda.matematica'],
    description: 'Define uma função reutilizável e utiliza a biblioteca matemática Múkanda em perfil Python.',
    keyConcepts: ['def / kubanga', 'return / kuvutuka', 'módulos'],
    code: `# Módulo e função em perfil Python
kuzombela "mukanda.matematica"

kubanga hipotenusa(catetoA, catetoB):
  somaQuadrados = potencia(catetoA, 2) + potencia(catetoB, 2)
  kuvutuka raiz(somaQuadrados)

h = hipotenusa(3, 4)
kusoneka("Hipotenusa (3, 4):", h)`,
    conventionalCode: `import math

def hipotenusa(cateto_a, cateto_b):
    soma_quadrados = math.pow(cateto_a, 2) + math.pow(cateto_b, 2)
    return math.sqrt(soma_quadrados)

h = hipotenusa(3, 4)
print("Hipotenusa (3, 4):", h)`,
  },

  // ---- C# ----
  {
    id: 'ex-cs-hello',
    title: 'Estrutura C# em Kimbundu',
    difficulty: 'iniciante',
    category: 'fundamentos',
    recommendedLang: 'csharp',
    description: 'Sintaxe estrutural do C# (importação, bloco principal, tipos antes do nome e ";") escrita em Kimbundu.',
    keyConcepts: ['kuzombela "System";', 'kizuelu / monde', 'interpolação $"..."'],
    code: `// C# localizado em Kimbundu
kuzombela "System";

mukanda "OlaMukanda"
{
  kizuelu cidade = "Benguela";
  monde ano = 2026;

  kusoneka($"Olá mundo de {cidade} ({ano})!");
}`,
    conventionalCode: `using System;

namespace OlaMukanda
{
    internal class Program
    {
        static void Main(string[] args)
        {
            string cidade = "Benguela";
            int ano = 2026;

            Console.WriteLine($"Olá mundo de {cidade} ({ano})!");
        }
    }
}`,
  },
  {
    id: 'ex-cs-cond',
    title: 'Condicionais Tipadas',
    difficulty: 'iniciante',
    category: 'condicionais',
    recommendedLang: 'csharp',
    description: 'Decisões com parênteses obrigatórios, chavetas {} e ponto e vírgula em perfil C#.',
    keyConcepts: ['mbe / kusola / mukua', 'parênteses ( )', '; obrigatório'],
    code: `kuzombela "System";

mukanda "NotasCSharp"
{
  monde nota = 15.5;

  mbe (nota >= 14)
  {
    kusoneka($"Nota {nota}: Distinção!");
  }
  kusola (nota >= 10)
  {
    kusoneka($"Nota {nota}: Aprovado.");
  }
  mukua
  {
    kusoneka($"Nota {nota}: Recuperação.");
  }
}`,
    conventionalCode: `using System;

namespace NotasCSharp
{
    internal class Program
    {
        static void Main(string[] args)
        {
            double nota = 15.5;

            if (nota >= 14)
                Console.WriteLine($"Nota {nota}: Distinção!");
            else if (nota >= 10)
                Console.WriteLine($"Nota {nota}: Aprovado.");
            else
                Console.WriteLine($"Nota {nota}: Recuperação.");
        }
    }
}`,
  },
  {
    id: 'ex-cs-loop',
    title: 'Tabuada com Ciclo C#',
    difficulty: 'intermedio',
    category: 'ciclos',
    recommendedLang: 'csharp',
    description: 'Ciclo de 3 partes do C# (início; condição; incremento i++) em Kimbundu.',
    keyConcepts: ['kulandula (monde i=...; ...; i++)', 'i++', 'interpolação'],
    code: `kuzombela "System";

mukanda "TabuadaCSharp"
{
  monde numero = 7;
  kusoneka($"Tabuada do {numero}:");

  kulandula (monde i = 1; i <= 5; i++)
  {
    monde res = numero * i;
    kusoneka($"{numero} x {i} = {res}");
  }
}`,
    conventionalCode: `using System;

namespace TabuadaCSharp
{
    internal class Program
    {
        static void Main(string[] args)
        {
            int numero = 7;
            Console.WriteLine($"Tabuada do {numero}:");

            for (int i = 1; i <= 5; i++)
            {
                int res = numero * i;
                Console.WriteLine($"{numero} x {i} = {res}");
            }
        }
    }
}`,
  },
  {
    id: 'ex-cs-methods',
    title: 'Métodos e Math.Sqrt',
    difficulty: 'avancado',
    category: 'funcoes',
    recommendedLang: 'csharp',
    dependencies: ['mukanda.matematica'],
    description: 'Método tipado em Kimbundu chamando a API oficial Math.Pow / Math.Sqrt do .NET.',
    keyConcepts: ['kubanga monde', 'kuvutuka', 'Math.Pow / Math.Sqrt'],
    code: `kuzombela "System";

mukanda "HipotenusaCSharp"
{
  kubanga monde Hipotenusa(monde a, monde b)
  {
    monde soma = Math.Pow(a, 2) + Math.Pow(b, 2);
    kuvutuka Math.Sqrt(soma);
  }

  monde h = Hipotenusa(3, 4);
  kusoneka($"Hipotenusa (3, 4) = {h}");
}`,
    conventionalCode: `using System;

namespace HipotenusaCSharp
{
    internal class Program
    {
        static double Hipotenusa(double a, double b)
        {
            double soma = Math.Pow(a, 2) + Math.Pow(b, 2);
            return Math.Sqrt(soma);
        }

        static void Main(string[] args)
        {
            double h = Hipotenusa(3, 4);
            Console.WriteLine($"Hipotenusa (3, 4) = {h}");
        }
    }
}`,
  },

  // ---- VISUALG ----
  {
    id: 'ex-alg-input',
    title: 'Soma Interactiva',
    difficulty: 'iniciante',
    category: 'fundamentos',
    recommendedLang: 'visualg',
    description: 'Declaração explícita antes de iniciar o bloco kuyantika ... kuzuba no estilo VisuAlg.',
    keyConcepts: ['mukanda / algoritmo', 'kuyantika ... kuzuba', 'kutanga / leia'],
    code: `// Perfil VisuAlg (blocos com kuyantika ... kuzuba)
mukanda "SomaSimples"
kulunda a: monde = 0
kulunda b: monde = 0
kulunda total: monde = 0

kuyantika
  a = kutanga("Primeiro número: ")
  b = kutanga("Segundo número: ")
  total = a + b
  kusoneka("A soma é:", total)
kuzuba`,
    conventionalCode: `algoritmo "SomaSimples"
var
  a, b, total: real
inicio
  escreva("Primeiro número: ")
  leia(a)
  escreva("Segundo número: ")
  leia(b)
  total <- a + b
  escreval("A soma é: ", total)
fimalgoritmo`,
  },
  {
    id: 'ex-alg-loop',
    title: 'Contagem com Ciclo',
    difficulty: 'intermedio',
    category: 'ciclos',
    recommendedLang: 'visualg',
    description: 'Repetição estruturada com intervalo definido em VisuAlg.',
    keyConcepts: ['kulandula / para', 'kuyantika ... kuzuba', 'contador'],
    code: `mukanda "ContagemVisualg"
kulunda limite: monde = 5

kuyantika
  kusoneka("Contagem progressiva:")
  kulandula i = 1..limite kuyantika
    kusoneka("Passo:", i)
  kuzuba
kuzuba`,
    conventionalCode: `algoritmo "ContagemVisualg"
var
  i, limite: inteiro
inicio
  limite <- 5
  escreval("Contagem progressiva:")
  para i de 1 ate limite faca
    escreval("Passo: ", i)
  fimpara
fimalgoritmo`,
  },

  // ---- PORTUGOL STUDIO ----
  {
    id: 'ex-por-cond',
    title: 'Decisão com Chavetas',
    difficulty: 'iniciante',
    category: 'condicionais',
    recommendedLang: 'portugol',
    description: 'Estrutura programa { ... } com blocos em chavetas e tipos explícitos do Portugol Studio.',
    keyConcepts: ['programa { }', 'se / senao se / senao', 'tipos explícitos'],
    code: `// Perfil Portugol Studio (blocos em chavetas)
mukanda "NotasPortugol" {
  kulunda nota: monde = 15

  mbe (nota >= 14) {
    kusoneka("Aprovado com distinção!")
  } kusola (nota >= 10) {
    kusoneka("Aprovado.")
  } mukua {
    kusoneka("Precisa de recuperação.")
  }
}`,
    conventionalCode: `programa {
  funcao inicio() {
    inteiro nota = 15

    se (nota >= 14) {
      escreva("Aprovado com distinção!")
    } senao se (nota >= 10) {
      escreva("Aprovado.")
    } senao {
      escreva("Precisa de recuperação.")
    }
  }
}`,
  },
  {
    id: 'ex-por-loop',
    title: 'Média e Ciclo Enquanto',
    difficulty: 'intermedio',
    category: 'ciclos',
    recommendedLang: 'portugol',
    description: 'Uso de acumulador e ciclo ekiba (enquanto) dentro do bloco principal Portugol.',
    keyConcepts: ['ekiba / enquanto', 'acumulador', 'cálculo de média'],
    code: `mukanda "MediaSimples" {
  kulunda contador: monde = 1
  kulunda soma: monde = 0

  ekiba (contador <= 4) {
    soma = soma + (contador * 4)
    contador = contador + 1
  }

  kulunda media: monde = soma / 4
  kusoneka("Média final:", media)
}`,
    conventionalCode: `programa {
  funcao inicio() {
    inteiro contador = 1
    real soma = 0

    enquanto (contador <= 4) {
      soma = soma + (contador * 4)
      contador = contador + 1
    }

    real media = soma / 4
    escreva("Média final: ", media)
  }
}`,
  },
];

export const TUTORIALS: TutorialLesson[] = [
  {
    id: 'tut-cs',
    title: 'C# em Kimbundu: Estrutura .NET',
    targetLanguage: 'csharp',
    difficulty: 'iniciante',
    durationMin: 8,
    summary: 'Escreva com as regras reais do C# (tipos antes do nome, chavetas {}, parênteses e ";") usando palavras-chave em Kimbundu.',
    steps: [
      {
        heading: '1. Estrutura de um programa C# localizado',
        objective: 'Organizar o ficheiro com kuzombela, mukanda e ";".',
        body: 'Na Kisonéku, C# mantém a sua estrutura oficial (importação no topo, bloco delimitado por chavetas e ponto e vírgula no fim das instruções), mas as palavras-chave ficam em Kimbundu.',
        codeSnippet: `kuzombela "System";

mukanda "MeuApp"
{
  kusoneka("Olá em C#!");
}`,
        conventionalSnippet: `using System;
namespace MeuApp {
  class Program {
    static void Main() {
      Console.WriteLine("Olá em C#!");
    }
  }
}`,
        tip: 'Se faltar um ";" no fim da instrução, o validador bloqueia a execução e aponta a linha exacta.',
        quiz: {
          question: 'O que é obrigatório no fim das instruções simples em C#?',
          options: ['Dois pontos ":"', 'Ponto e vírgula ";"', 'Palavra "kuzuba"', 'Nada'],
          correctIndex: 1,
          explanation: 'Em C#, cada instrução simples termina com ponto e vírgula ";".',
        },
      },
      {
        heading: '2. Tipos antes do nome e interpolação',
        objective: 'Declarar variáveis tipadas com kizuelu, monde e kifa.',
        body: 'Assim como em C# (string/int/bool), no perfil C# · Kimbundu o tipo precede o nome da variável: kizuelu nome = "Ana"; e monde idade = 20;.',
        codeSnippet: `kuzombela "System";

mukanda "TiposCSharp"
{
  kizuelu nome = "Ana";
  monde idade = 20;
  kusoneka($"{nome}, {idade} anos");
}`,
        conventionalSnippet: `string nome = "Ana";
int idade = 20;
Console.WriteLine($"{nome}, {idade} anos");`,
        quiz: {
          question: 'Qual declaração segue o estilo tipado do C# em Kimbundu?',
          options: ['nome = "Ana"', 'kizuelu nome = "Ana";', 'nome: texto = "Ana"', 'kulunda nome'],
          correctIndex: 1,
          explanation: 'Em C# localizado, o tipo vem antes do nome e termina com ";".',
        },
      },
      {
        heading: '3. Decisões e ciclo de 3 partes',
        objective: 'Usar mbe (cond) e kulandula (monde i = 1; i <= 4; i++).',
        body: 'Toda condição exige parênteses () e o ciclo iterativo do C# mantém as 3 partes separadas por ";".',
        codeSnippet: `kuzombela "System";

mukanda "FluxoCSharp"
{
  kulandula (monde i = 1; i <= 4; i++)
  {
    mbe (i % 2 == 0)
    {
      kusoneka($"{i} é par");
    }
    mukua
    {
      kusoneka($"{i} é ímpar");
    }
  }
}`,
        conventionalSnippet: `for (int i = 1; i <= 4; i++) {
  if (i % 2 == 0)
    Console.WriteLine($"{i} é par");
  else
    Console.WriteLine($"{i} é ímpar");
}`,
        quiz: {
          question: 'Como se incrementa i em 1 no ciclo C#?',
          options: ['i++', 'passo 1', 'range(1)', 'i := i + 1'],
          correctIndex: 0,
          explanation: 'Em C#, o operador "++" incrementa a variável em 1.',
        },
      },
    ],
  },
  {
    id: 'tut-py',
    title: 'Python na Prática: Indentação e Fluxo',
    targetLanguage: 'python',
    difficulty: 'iniciante',
    durationMin: 6,
    summary: 'Domine a sintaxe enxuta do Python: atribuição directa, comentários "#", blocos com ":" e recuo, e funções.',
    steps: [
      {
        heading: '1. Variáveis sem palavra-chave',
        objective: 'Escrever programas Python sem cabeçalho nem ";".',
        body: 'Em Python, não se declara tipo nem "var" antes da variável: atribua directamente com "=". Os comentários usam "#" (nunca "//").',
        codeSnippet: `# Programa Python limpo
nome = "Luanda"
pontos = 100
kusoneka("Equipa:", nome, "| Pontos:", pontos)`,
        conventionalSnippet: `nome = "Luanda"
pontos = 100
print("Equipa:", nome, "| Pontos:", pontos)`,
        quiz: {
          question: 'Qual símbolo inicia um comentário de linha em Python?',
          options: ['//', '#', '/*', '--'],
          correctIndex: 1,
          explanation: 'Python utiliza "#" para comentários de linha.',
        },
      },
      {
        heading: '2. Blocos por dois pontos e indentação',
        objective: 'Usar mbe/kusola/mukua com ":" sem chavetas nem kuzuba.',
        body: 'Em vez de chavetas "{}" ou palavras de encerramento como "kuzuba", Python usa ":" no fim do cabeçalho e define o bloco pelo recuo à direita.',
        codeSnippet: `idade = 19

mbe idade >= 18:
  kusoneka("Maior de idade")
mukua:
  kusoneka("Menor de idade")`,
        conventionalSnippet: `idade = 19

if idade >= 18:
    print("Maior de idade")
else:
    print("Menor de idade")`,
      },
    ],
  },
  {
    id: 'tut-alg',
    title: 'VisuAlg: Algoritmos Estruturados',
    targetLanguage: 'visualg',
    difficulty: 'iniciante',
    durationMin: 6,
    summary: 'Estruture algoritmos clássicos com declaração prévia de variáveis e blocos delimitados por kuyantika e kuzuba.',
    steps: [
      {
        heading: '1. Secção de declaração e início',
        objective: 'Declarar todas as variáveis antes de abrir kuyantika.',
        body: 'No VisuAlg, primeiro define-se o nome do algoritmo (mukanda/algoritmo), depois declaram-se as variáveis com tipo (monde/kizuelu/kifa) e só depois começa o corpo com kuyantika ... kuzuba.',
        codeSnippet: `mukanda "SaudacaoAlg"
kulunda nome: kizuelu = "Huambo"

kuyantika
  kusoneka("Bem-vindo ao", nome)
kuzuba`,
        conventionalSnippet: `algoritmo "SaudacaoAlg"
var
  nome: caractere
inicio
  nome <- "Huambo"
  escreval("Bem-vindo ao ", nome)
fimalgoritmo`,
        tip: 'VisuAlg não suporta importação de módulos externos (kuzombela).',
      },
    ],
  },
  {
    id: 'tut-por',
    title: 'Portugol Studio: Blocos e Tipos',
    targetLanguage: 'portugol',
    difficulty: 'iniciante',
    durationMin: 6,
    summary: 'Aprenda a estrutura programa { ... }, tipos explícitos e laços com chavetas do Portugol Studio.',
    steps: [
      {
        heading: '1. Bloco principal com chavetas',
        objective: 'Organizar instruções dentro de mukanda "Nome" { ... }.',
        body: 'O Portugol Studio combina leitura didáctica em português com estrutura de blocos em chavetas "{}". Todas as variáveis devem ser declaradas antes do uso.',
        codeSnippet: `mukanda "ExemploPortugol" {
  kulunda x: monde = 10
  mbe (x > 5) {
    kusoneka("Maior que 5:", x)
  }
}`,
        conventionalSnippet: `programa {
  funcao inicio() {
    inteiro x = 10
    se (x > 5) {
      escreva("Maior que 5: ", x)
    }
  }
}`,
        quiz: {
          question: 'Como são delimitados os blocos no Portugol Studio?',
          options: ['Por ":" e recuo', 'Por chavetas { }', 'Por inicio e fimalgoritmo', 'Sem delimitadores'],
          correctIndex: 1,
          explanation: 'Portugol Studio utiliza chavetas "{ }" para abrir e fechar blocos.',
        },
      },
    ],
  },
];

export const EXERCISES: ProgrammingExercise[] = [
  {
    id: 'exer-py-1',
    title: 'Saudação Angolana (Python)',
    targetLanguage: 'python',
    difficulty: 'iniciante',
    prompt: 'Escreva um programa em perfil Python que imprima exactamente duas linhas:\n1) Olá Angola\n2) Kisonéku activa',
    hint: 'Use duas chamadas a kusoneka("...") sem cabeçalho nem ";".',
    starterCode: `# Perfil Python — complete as duas saídas
kusoneka("Olá Angola")
`,
    expectedOutputLines: ['Olá Angola', 'Kisonéku activa'],
  },
  {
    id: 'exer-py-2',
    title: 'Contagem de 1 a 4 (Python)',
    targetLanguage: 'python',
    difficulty: 'intermedio',
    prompt: 'Use um ciclo kulandula com ":" e indentação para imprimir 1, 2, 3 e 4, um por linha.',
    hint: 'kulandula i = 1..4:\n  kusoneka(i)',
    starterCode: `# Perfil Python — ciclo de 1 a 4
`,
    expectedOutputLines: ['1', '2', '3', '4'],
  },
  {
    id: 'exer-cs-1',
    title: 'Olá Mundo em C# (Kimbundu)',
    targetLanguage: 'csharp',
    difficulty: 'iniciante',
    prompt: 'Complete o programa C# em Kimbundu para imprimir exactamente:\n1) Olá C#\n2) Angola',
    hint: 'kusoneka("Angola");',
    starterCode: `kuzombela "System";

mukanda "ExercicioCS"
{
  kusoneka("Olá C#");
}
`,
    expectedOutputLines: ['Olá C#', 'Angola'],
  },
  {
    id: 'exer-cs-2',
    title: 'Método Quadrado (C#)',
    targetLanguage: 'csharp',
    difficulty: 'avancado',
    prompt: 'Altere o método Quadrado(monde x) para retornar x * x e imprimir 81.',
    hint: 'kuvutuka x * x;',
    starterCode: `kuzombela "System";

mukanda "ExercicioQuadrado"
{
  kubanga monde Quadrado(monde x)
  {
    kuvutuka x;
  }

  kusoneka(Quadrado(9));
}
`,
    expectedOutputLines: ['81'],
  },
  {
    id: 'exer-alg-1',
    title: 'Dobro de um número (VisuAlg)',
    targetLanguage: 'visualg',
    difficulty: 'iniciante',
    prompt: 'Leia um número com kutanga e imprima apenas o seu dobro.',
    hint: 'n = kutanga("Número: ")\nkusoneka(n * 2)',
    starterCode: `mukanda "DobroVisualg"
kulunda n: monde = 0

kuyantika
  n = kutanga("Número: ")
kuzuba
`,
    inputs: ['15'],
    expectedOutputLines: ['30'],
  },
  {
    id: 'exer-por-1',
    title: 'Soma em Portugol Studio',
    targetLanguage: 'portugol',
    difficulty: 'iniciante',
    prompt: 'Declare duas variáveis inteiras a = 12 e b = 8 e imprima apenas o valor da soma (20).',
    hint: 'kusoneka(a + b)',
    starterCode: `mukanda "SomaPortugol" {
  kulunda a: monde = 12
  kulunda b: monde = 8
}
`,
    expectedOutputLines: ['20'],
  },
];

export const PROGRAMMING_DICTIONARY: DictionaryTermEntry[] = [
  {
    term: 'Saída (Output)',
    category: 'E/S',
    definition: 'Apresenta texto ou valores na consola durante a execução.',
    kimbunduKeyword: 'kusoneka',
    syntaxByLang: {
      python: 'print(x)',
      csharp: 'Console.WriteLine(x);',
      visualg: 'escreval(x)',
      portugol: 'escreva(x)',
    },
    example: 'Console.WriteLine("Olá");',
  },
  {
    term: 'Entrada (Input)',
    category: 'E/S',
    definition: 'Solicita e lê dados digitados pelo utilizador.',
    kimbunduKeyword: 'kutanga',
    syntaxByLang: {
      python: 'input("...")',
      csharp: 'Console.ReadLine()',
      visualg: 'leia(x)',
      portugol: 'leia(x)',
    },
    example: 'string nome = Console.ReadLine();',
  },
  {
    term: 'Variável',
    category: 'Memória',
    definition: 'Espaço identificado na memória cujo valor pode mudar.',
    kimbunduKeyword: 'kulunda',
    syntaxByLang: {
      python: 'x = 10',
      csharp: 'int x = 10;',
      visualg: 'var x: inteiro',
      portugol: 'inteiro x = 10',
    },
    example: 'int idade = 21;',
  },
  {
    term: 'Condicional (Se)',
    category: 'Fluxo',
    definition: 'Executa um bloco apenas quando uma condição lógica é verdadeira.',
    kimbunduKeyword: 'mbe / kusola / mukua',
    syntaxByLang: {
      python: 'if cond:',
      csharp: 'if (cond) { }',
      visualg: 'se cond entao ... fimse',
      portugol: 'se (cond) { }',
    },
    example: 'if (nota >= 10) { Console.WriteLine("Aprovado"); }',
  },
  {
    term: 'Ciclo Definido (For)',
    category: 'Fluxo',
    definition: 'Repete um bloco com um contador que avança num intervalo.',
    kimbunduKeyword: 'kulandula',
    syntaxByLang: {
      python: 'for i in range(1, 5):',
      csharp: 'for (int i = 1; i <= 5; i++) { }',
      visualg: 'para i de 1 ate 5 faca',
      portugol: 'para (inteiro i = 1; i <= 5; i++) { }',
    },
    example: 'for (int i = 1; i <= 5; i++) { }',
  },
  {
    term: 'Função / Método',
    category: 'Modularidade',
    definition: 'Bloco reutilizável que recebe parâmetros e pode retornar um valor.',
    kimbunduKeyword: 'kubanga / kuvutuka',
    syntaxByLang: {
      python: 'def soma(a, b):',
      csharp: 'static int Soma(int a, int b) { }',
      visualg: 'funcao soma(a, b: inteiro): inteiro',
      portugol: 'funcao inteiro soma(inteiro a, inteiro b)',
    },
    example: 'static int Dobro(int x) { return x * 2; }',
  },
  {
    term: 'Importação / Namespace',
    category: 'Módulos',
    definition: 'Disponibiliza bibliotecas ou classes externas no ficheiro actual.',
    kimbunduKeyword: 'kuzombela',
    syntaxByLang: {
      python: 'import math',
      csharp: 'using System;',
      visualg: '(não suportado)',
      portugol: 'inclua biblioteca Matematica',
    },
    example: 'using System;',
  },
];

export const ERROR_GUIDE: ErrorGuideEntry[] = [
  {
    code: 'E_CS_MISSING_SEMICOLON',
    title: 'Falta ";" em C#',
    targetLanguage: 'csharp',
    cause: 'No perfil C#, todas as instruções simples terminam com ponto e vírgula ";".',
    howToFix: 'Adicione ";" no final da instrução indicada.',
    badExample: 'kusoneka("Olá")',
    goodExample: 'kusoneka("Olá");',
  },
  {
    code: 'E_CS_EXPECT_PARENS',
    title: 'Condição sem parênteses em C#',
    targetLanguage: 'csharp',
    cause: 'No perfil C#, as condições de "mbe" e "ekiba" devem estar entre parênteses.',
    howToFix: 'Envolva a condição em "(" e ")".',
    badExample: 'mbe nota >= 10 { }',
    goodExample: 'mbe (nota >= 10) { }',
  },
  {
    code: 'CROSS_TARGET_CONSTRUCT',
    title: 'Sintaxe de outra linguagem',
    targetLanguage: 'all',
    cause: 'Escreveu uma palavra-chave ou comentário exclusivo de outra linguagem de destino.',
    howToFix: 'Use a sintaxe do perfil activo ou clique em "Converter" no aviso do editor.',
    badExample: '// comentário em modo Python\nnamespace App { }',
    goodExample: '# comentário em modo Python\nkusoneka("Olá")',
  },
  {
    code: 'E_PY_NO_VAR_KEYWORD',
    title: 'Declaração explícita em Python',
    targetLanguage: 'python',
    cause: 'Python usa tipagem dinâmica por atribuição directa, sem "kulunda", "var" ou "const".',
    howToFix: 'Remova a palavra-chave de declaração e atribua directamente.',
    badExample: 'kulunda x = 10',
    goodExample: 'x = 10',
  },
  {
    code: 'E_BLOCK_CLOSE',
    title: 'Bloco aberto sem encerramento',
    targetLanguage: 'all',
    cause: 'Um bloco foi aberto com "{" ou "kuyantika" sem o correspondente "}" ou "kuzuba".',
    howToFix: 'Feche todos os blocos abertos respeitando o delimitador da linguagem activa.',
    badExample: 'if (x > 5) {\n  Console.WriteLine(x);',
    goodExample: 'if (x > 5) {\n  Console.WriteLine(x);\n}',
  },
  {
    code: 'E_DIV_ZERO',
    title: 'Divisão por zero',
    targetLanguage: 'all',
    cause: 'O divisor de "/" ou "%" avaliou para 0 durante a execução.',
    howToFix: 'Valide se o divisor é diferente de zero antes de dividir.',
    badExample: 'kusoneka(10 / 0)',
    goodExample: 'mbe d != 0:\n  kusoneka(10 / d)',
  },
];
