# Quando dá

Organizador de datas do grupo: cada pessoa marca no calendário quando não pode, e cada evento mostra as melhores datas para quem vai.

Site estático (GitHub Pages) com login Google e dados no Firebase (Firestore).

## Arquivos

- `index.html`: o app inteiro (telas, estilo e lógica).
- `firebase.js`: login com Google, checagem da lista de acesso e conexão com o Firestore.
- `firebase-config.js`: configuração do projeto Firebase (não é segredo).
- `firestore.rules`: regras de segurança. Cole no console do Firebase em Firestore Database > Regras.

Quem vê quem: cada pessoa só lê as datas de quem divide um grupo (criado por um administrador na tela Acesso) ou um evento com ela. As coleções `groups` e `vis` guardam isso; o app do administrador mantém `vis` em dia sozinho.

## Quem vê o quê

- Só entra quem tiver o e-mail na coleção `members` (a tela **Acesso**, visível para administradores, gerencia essa lista).
- Todos do grupo veem as datas marcadas de todos.
- Um evento aparece para quem criou, para os participantes e para os administradores. Só quem criou e os administradores editam, fixam a data ou excluem.
- A data fixada de um evento vira "não posso" para os participantes nos outros eventos, sem mostrar o nome do evento.

## Dados

- `members/{email}`: `{role: 'admin' | 'member', uid, name, added}`
- `people/{uid}`: `{name, color, marks, weekly, fixed, updated}`
- `events/{id}`: `{title, from, to, days, people, note, by, created, chosen}`
- `busy/{eventId}`: `{d, p, by}`

## Primeiro administrador

No console do Firebase, em Firestore Database, crie a coleção `members` com um documento cujo ID é o seu e-mail Google em minúsculas e um campo `role` (string) = `admin`. Depois disso, tudo se gerencia pela tela Acesso.
