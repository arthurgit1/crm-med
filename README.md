# Plantão

Aplicação web responsiva para registrar plantões e acompanhar horas e valores por mês. Feita com Angular e TypeScript.

## Executar localmente

Abra um terminal nesta pasta e execute:

```powershell
npm.cmd install
npm.cmd start
```

Abra `http://localhost:4200`. O servidor recarrega a aplicação quando os arquivos são alterados.

Para validar a compilação e executar os testes:

```powershell
npm.cmd run build
npm.cmd test -- --watch=false
```

## O que já funciona

- Cadastro de plantão com data, horário, local, valor e situação.
- Navegação entre meses e resumo de quantidade, horas realizadas, previsão, valores a receber e valores pagos.
- Cálculo de duração para plantões que atravessam a meia-noite.
- Atualização de situação e exclusão de plantões.
- Persistência local no navegador usando `localStorage`.

## Limites desta versão

Esta é uma primeira versão para validar o fluxo. Ainda não há contas, login, API, sincronização entre dispositivos, backup nem proteção de dados por usuário. Os dados ficam somente no navegador e podem ser perdidos ao limpar seus dados locais; não use como registro oficial de pagamento. Os valores são estimativas baseadas no que foi cadastrado e não calculam descontos.

Antes de transformar em SaaS, o próximo passo é escolher e implementar uma API e autenticação seguras, com autorização por usuário e armazenamento persistente no servidor.
