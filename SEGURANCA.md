# Trancar o calendário (passo a passo)

Hoje qualquer pessoa que abrir o site pode criar uma conta e ver tudo (diário, cartas, agenda). Estas regras deixam entrar só as duas contas do clube. A estante também lê o clube com a conta do calendário, então ela continua funcionando.

## 1. Pegar os dois UIDs
1. Abra o [console do Firebase](https://console.firebase.google.com/) e escolha o projeto **calendario-3b725**.
2. **Authentication** > aba **Users**.
3. Na linha de cada uma de vocês, copie o valor da coluna **User UID**. Se aparecerem contas que você não conhece, **não** copie: são de gente que se cadastrou pelo link.

## 2. Trocar as regras
1. **Firestore Database** > aba **Regras**.
2. Apague tudo e cole o conteúdo do arquivo `firestore.rules` desta pasta.
3. Troque `COLE_AQUI_O_UID_DE_JOVANNA` e `COLE_AQUI_O_UID_DA_LETICIA` pelos dois UIDs (entre aspas, como já está).
4. Clique em **Publicar**.

## 3. Conferir
- Abra o calendário já logada: agenda, livros e diário aparecem normalmente.
- Peça para a Letícia abrir o dela. Se ela não vir nada, o UID dela está errado.
- Se algo der errado, na aba **Regras** abra o histórico e volte para a versão anterior.

## 4. Fechar o cadastro (recomendado)
**Authentication** > **Settings** > **User actions**: desligue **Enable create (sign-up)**, se a opção aparecer. Com as regras acima os cadastros novos já não enxergam nada, mas assim nem criam conta.

## 5. Limpar contas desconhecidas
Em **Authentication** > **Users**, apague qualquer conta que não seja de vocês duas.

## O que isto não resolve
- A trava do diário ("só vejo o que ela escreveu depois de salvar o meu") é feita pelo aplicativo. Como vocês duas podem ler o banco, uma pessoa que mexa direto no banco consegue ver antes. Para um clube de duas pessoas que confiam uma na outra isso costuma bastar.
- A foto de perfil e as imagens passam pelo Cloudinary. O Worker da Cloudflare confere o login no Firestore, então com estas regras só vocês duas conseguem assinar um envio.
