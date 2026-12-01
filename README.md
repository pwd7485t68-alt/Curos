# Curso Cutski Pro

Projeto inicial de uma plataforma de curso com:
- Página de vendas em português, tema claro branco/roxo.
- Cadastro e login de alunos.
- Área do aluno e progresso das aulas.
- Painel ADM restrito ao e-mail `contamgg4@gmail.com`.
- Gestão de alunos e pagamentos.
- Campo para adicionar/remover o Access Token do Mercado Pago (vazio por padrão).
- Criação de cobrança Pix de R$ 29,90 e liberação após confirmação do pagamento.

## Requisitos
- Node.js 18 ou superior.
- Uma hospedagem que rode Node.js e permita armazenamento persistente (volume/disco para `data/`).
- Domínio com HTTPS para produção.

## Instalação local
1. Descompacte o projeto.
2. Copie `.env.example` para `.env`.
3. Gere um segredo JWT longo e aleatório e defina `JWT_SECRET`.
4. Defina `ADMIN_PASSWORD` com uma senha forte (mínimo 10 caracteres).
5. Mantenha `MERCADOPAGO_ACCESS_TOKEN` vazio por enquanto.
6. Execute:
   ```bash
   npm install
   npm start
   ```
7. Abra `http://localhost:3000`.

O primeiro acesso administrativo usa:
- E-mail: `contamgg4@gmail.com`
- Senha: o valor que você colocou em `ADMIN_PASSWORD`.

**A senha administrativa não foi definida neste projeto.** Configure-a no `.env` antes de iniciar o servidor.

## Ativar Pix depois
1. Crie/acesse sua conta Mercado Pago e gere o Access Token apropriado.
2. Entre no site com a conta ADM.
3. Abra Painel administrativo → Mercado Pago.
4. Cole o Access Token e salve.
5. Cadastre no painel do Mercado Pago a URL de webhook exibida na tela:
   `https://SEU-DOMINIO.com/api/webhooks/mercadopago`
6. Configure `BASE_URL` com seu domínio HTTPS e reinicie a aplicação se alterar variáveis de ambiente.

A aplicação consulta o pagamento diretamente na API do Mercado Pago antes de liberar o curso. Para produção, configure também o segredo de assinatura de Webhooks (`MP_WEBHOOK_SECRET`) e valide as notificações conforme a documentação oficial do Mercado Pago antes de receber pagamentos reais.

## Segurança e publicação
- Nunca coloque Access Token em HTML, JavaScript público, repositório ou mensagem.
- Use HTTPS obrigatório em produção.
- Defina `JWT_SECRET` e `ADMIN_PASSWORD` fortes e únicos.
- Faça backup do diretório `data/`; ele contém contas, progresso e configuração do token.
- Restrinja o acesso ao servidor e mantenha Node.js e dependências atualizados.
- Configure limites de tentativas de login, monitoramento e validação de assinatura de webhook antes de uma operação comercial real.
- O projeto é um starter funcional para implantação, mas ainda precisa ser publicado e revisado/configurado no ambiente de hospedagem antes de vender.

## Conteúdo
As aulas estão cadastradas como trilha/ementa inicial. Você deve inserir os vídeos, PDFs e materiais reais de cada aula antes de anunciar o curso como conteúdo completo.
