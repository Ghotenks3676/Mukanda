import fs from 'node:fs';
import path from 'node:path';

const gradlePath = path.resolve('apps/ide/src-tauri/gen/android/app/build.gradle.kts');
if (!fs.existsSync(gradlePath)) {
  console.error('build.gradle.kts não encontrado:', gradlePath);
  process.exit(1);
}

let content = fs.readFileSync(gradlePath, 'utf8');

if (!content.includes('java.io.FileInputStream')) {
  content = `import java.io.FileInputStream\nimport java.util.Properties\n\n${content}`;
}

const signingBlock = `
    signingConfigs {
        create("release") {
            val keystorePropertiesFile = rootProject.file("keystore.properties")
            val keystoreProperties = Properties()
            if (keystorePropertiesFile.exists()) {
                keystoreProperties.load(FileInputStream(keystorePropertiesFile))
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
            }
        }
    }
`;

if (!content.includes('signingConfigs')) {
  content = content.replace(/android\s*\{/, (m) => `${m}\n${signingBlock}`);
}

if (!content.includes('signingConfigs.getByName("release")')) {
  content = content.replace(
    /getByName\("release"\)\s*\{/,
    (m) => `${m}\n            signingConfig = signingConfigs.getByName("release")`
  );
}

fs.writeFileSync(gradlePath, content, 'utf8');
console.log('Configuração de assinatura Android aplicada em', gradlePath);
