# Instruções do projeto

## Commits e atribuição

- Use Conventional Commits no formato `tipo(escopo): descrição`, com escopo opcional. Escreva a descrição em português e agrupe mudanças pelo propósito do commit.
- Jamais atribua autoria, coautoria, revisão ou crédito a agentes de IA em commits, pull requests, código, documentação ou outros artefatos do projeto. Essa regra inclui trailers como `Co-authored-by`, créditos em comentários e assinaturas de conteúdo gerado.
- Preserve os avisos de licença e a atribuição ao código de terceiros.

## Arquitetura

- Use o SDK oficial do Orca. Mantenha a instalação por pasta e o carregamento direto de TypeScript pelo Orca.
- Separe painel, cliente ClickUp, worker e contratos compartilhados. Mantenha um componente ou uma classe por arquivo e organize o estado do painel por fluxo.
- Guarde o token pessoal apenas no cofre do Orca. Mantenha credenciais fora de logs, fixtures e arquivos versionados.

## Validação

- Para validar uma alteração, instale as dependências com `npm ci`, gere os tipos com `orca plugin types .` e rode `npm run lint`, `npm run typecheck`, `orca plugin validate .`, `orca plugin test .` e `orca plugin check .`. No Linux, use `orca-ide` se esse for o nome do executável.
- Atualize o README quando mudar a instalação ou o fluxo de uso. Ao relatar a validação, indique quais verificações rodaram e quais ficaram pendentes.
