# Calend.rio

Um painel de casal/clube: calendário de provas/atividades (com eventos recorrentes), uma timeline com tudo que vocês já viveram juntas e uma biblioteca de leitura compartilhada (com diário por capítulo, teorias secretas reveladas quando as duas pessoas enviarem, discussão liberada após a revelação, estatísticas, premiações e uma página de memórias por livro concluído), relatórios dos encontros e datas especiais com contagem regressiva. Cada pessoa entra com sua própria conta, escolhe seu nome/foto/cor de perfil — suas anotações pessoais (diário, teorias, cartas) ficam separadas até o momento certo de revelar.

## Como rodar

```bash
npm install
npm start
```

Acesse `http://localhost:3000`. Na primeira vez, crie sua conta na aba **Cadastrar** (nome, e-mail e senha).

## Funcionalidades

- **Login/Cadastro** — cada pessoa tem sua própria conta, com "esqueci minha senha".
- **Meu perfil** — nome, foto e uma cor própria (aparece no avatar do topo e nas etiquetas de "quem fez o quê").
- **Calendário** — provas, atividades, trabalhos, com tema/disciplina, equipe e descrição, compartilhado entre todos os logados; eventos podem repetir toda semana até uma data. Clicar num evento mostra os detalhes; editar é um botão à parte.
- **Nossa Timeline** — linha do tempo com livros concluídos e datas especiais, em ordem cronológica.
- **Biblioteca** — livros planejados, lendo, prontos pra trocar, concluídos e abandonados, em ordem de leitura (lendo agora em destaque, com progresso). Busca automática de livro (Google Books/Open Library), roleta visual (capa + título) pra sortear o próximo, progresso de leitura por capítulo, e uma "carta pro futuro" selada ao começar um livro (só revela quando as duas terminam). O **placar da leitura** mostra o livro de cada uma lado a lado, com capítulos feitos e a previsão de término no ritmo atual.
- **Diário** — impressão, emoções e frase favorita por capítulo (durante a leitura, cada uma só vê o seu; quando o livro é concluído, o diário das duas aparece na cápsula do tempo das Memórias). A nota final aparece no último capítulo; livros sem número de capítulos têm o botão "Terminei este livro".
- **Secreto** — sua teoria sobre o capítulo fica travada até a outra pessoa também enviar a dela; aí revela as duas juntas.
- **Discussão** — chat por capítulo (ao vivo), liberado só depois da revelação do Secreto.
- **Estatísticas** — meta anual, hall da fama, sequência de leitura, notas médias, gêneros mais lidos, sugestões por pessoa.
- **Premiações** — melhor personagem, cena favorita, teoria mais maluca e maior surpresa de cada livro (também reveladas só depois que as duas responderem).
- **Memórias** — mural de frases favoritas e uma "cápsula do tempo" por livro concluído, com fotos, diário completo, premiações e as cartas seladas.
- **Relatórios** — registro de tópicos abordados, sugestões e feedback dos encontros do clube.
- **Datas especiais** — aniversário de namoro (repete todo ano) ou datas únicas, com contagem de dias e um selo no cabeçalho pra próxima chegando.
- **Sino de atividades** — um sino no topo com o feed do que a outra pessoa fez no clube (diário, teoria, carta, nota).
- **Backup** — baixa (e restaura) tudo em `.json`.
- Visual de "diário aconchegante", igual ao da Minha Estante (papel, tinta azul-noite, amora, letra de caderno).

## Stack

- **Frontend:** HTML, CSS e JavaScript puros (módulos ES), sem build step.
- **Servidor:** Node.js + Express, servindo apenas os arquivos estáticos de `public/`.
- **Autenticação:** [Firebase Authentication](https://firebase.google.com/docs/auth) (e-mail/senha).
- **Dados:** [Firebase Firestore](https://firebase.google.com/docs/firestore), acessado direto do navegador (configuração em `public/js/core/firebase-config.js`). Tudo sincroniza em tempo real entre as contas logadas.
- **Fotos:** [Cloudinary](https://cloudinary.com) (hospedagem gratuita de imagens) + um [Worker da Cloudflare](https://workers.cloudflare.com) que assina os uploads — porque o Firebase Storage passou a exigir o plano pago (Blaze) só pra habilitar. Ver seção abaixo.

### Organização dos arquivos

```
public/
  index.html          ← estrutura de todas as telas
  style.css           ← todo o visual
  main.js             ← ponto de entrada único (carrega tudo abaixo)
  js/
    core/              ← infraestrutura, compartilhada por todo o app
      firebase-config.js
      auth.js          ← login/cadastro/logout
      auth-ui.js       ← liga os formulários de login às funções de auth.js
      db.js            ← todas as funções que leem/escrevem no Firestore
      upload.js        ← upload de foto (Cloudinary + Worker)
      util.js          ← helpers pequenos (confete, lembrar capítulo, etc.)
    features/          ← um arquivo por aba, cada um cuida só da sua parte
      calendario.js
      timeline.js
      biblioteca.js
      diario.js
      secreto.js
      memorias.js
      estatisticas.js
      premiacoes.js
      relatorios.js
      datas-especiais.js
      config.js
      sino.js
      fundo-frases.js
```

Cada arquivo em `features/` só conversa com o Firestore através de `js/core/db.js` — se um dia mudar como os dados são salvos, é só mexer ali.

### Configurando o Firebase

1. **Autenticação** — no [console do Firebase](https://console.firebase.google.com), vá em **Build → Authentication → Get started**, aba **Sign-in method**, e ative o provedor **E-mail/senha**.
2. **Firestore** — em **Build → Firestore Database → Create database**.
3. Na aba **Regras** do Firestore, use:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       function isSignedIn() { return request.auth != null; }

       match /users/{userId} {
         allow read: if isSignedIn();
         allow create, update: if isSignedIn() && request.auth.uid == userId;
       }

       match /events/{id} {
         allow read, write: if isSignedIn();
       }

       match /messages/{id} {
         allow read: if isSignedIn();
         allow create: if isSignedIn() && request.resource.data.uid == request.auth.uid;
         allow delete: if isSignedIn() && resource.data.uid == request.auth.uid;
       }

       match /watchlist/{id} {
         allow read, write: if isSignedIn();
       }

       match /reports/{id} {
         allow read: if isSignedIn();
         allow create: if isSignedIn() && request.resource.data.authorUid == request.auth.uid;
         allow delete: if isSignedIn() && resource.data.authorUid == request.auth.uid;
       }

       match /notifications/{id} {
         allow read: if isSignedIn();
         allow create: if isSignedIn() && request.resource.data.authorUid == request.auth.uid;
         allow delete: if isSignedIn() && resource.data.authorUid == request.auth.uid;
       }

       match /roles/{id} {
         allow read, write: if isSignedIn();
       }

       match /metas/{id} {
         allow read, write: if isSignedIn();
       }

       match /presentes/{id} {
         allow read, write: if isSignedIn();
       }

       match /config/{id} {
         allow read, write: if isSignedIn();
       }

       match /atividades/{id} {
         allow read: if isSignedIn();
         allow create: if isSignedIn() && request.resource.data.uid == request.auth.uid;
       }

       match /memorias_fotos/{id} {
         allow read, write: if isSignedIn();
       }

       match /roles_fotos/{id} {
         allow read, write: if isSignedIn();
       }

       match /datasEspeciais/{id} {
         allow read, write: if isSignedIn();
       }

       match /premiacoes/{livroId} {
         allow read, write: if isSignedIn();
       }

       match /livros/{livroId} {
         allow read, write: if isSignedIn();
         match /capitulos/{capId} {
           allow read, write: if isSignedIn();
           match /comentarios/{comId} {
             allow read: if isSignedIn();
             allow create: if isSignedIn() && request.resource.data.uid == request.auth.uid;
           }
         }
       }
     }
   }
   ```

   Isso exige estar logado para ler/escrever qualquer coisa — sem login, o Firestore recusa a conexão.

### Configurando fotos (Cloudinary + Worker da Cloudflare)

O upload de foto (Memórias, Config) precisa desses dois serviços gratuitos configurados. Sem eles, os campos de foto continuam funcionando normalmente — só o botão de upload não vai funcionar até isso ser configurado.

1. **Cloudinary** — crie uma conta grátis em [cloudinary.com](https://cloudinary.com). No Dashboard, anote: **Cloud name**, **API Key** e **API Secret**.
2. **Worker da Cloudflare** — em [dash.cloudflare.com](https://dash.cloudflare.com), crie um Worker novo (Workers & Pages → Create → Create Worker), cole o conteúdo de `cloudflare-worker/worker.js` deste repositório no editor, e publique.
3. No Worker, edite a constante `ORIGEM_PERMITIDA` no topo do arquivo pra ser a URL onde o Calend.rio está publicado (ex: sua URL do Render).
4. Em **Settings → Variables and Secrets** do Worker, adicione como **Secret**:
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (do Cloudinary)
   - `FIREBASE_WEB_API_KEY` — o mesmo `apiKey` que já está em `public/js/core/firebase-config.js`
   - `FIREBASE_PROJECT_ID` — `calendario-3b725`
5. Copie a URL do Worker publicado (algo como `https://calend-rio-fotos.SEU-SUBDOMINIO.workers.dev`) e cole na constante `URL_UPLOAD_FOTO` em `public/js/core/upload.js`.

## Deploy

Qualquer plataforma que rode Node.js funciona (Render, Railway, Fly.io, etc.):

1. `npm install`
2. `npm start` (ou configure o comando de start da plataforma para isso)
