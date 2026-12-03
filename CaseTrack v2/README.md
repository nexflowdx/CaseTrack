# CaseTrack V2

Versão isolada para homologação **somente com dados fictícios**. Não é um deploy, não usa a infraestrutura da escola e não substitui a V1. Não existe conexão com Login API, Gemini, SMTP ou banco. O app serve somente HTML/CSS/JavaScript, sem bibliotecas externas.

## Rodar para homologar

Na raiz da pasta `CaseTrack v2`:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Abra `http://localhost:8765/` no navegador desse computador. É necessário usar localhost (ou HTTPS numa futura homologação autorizada) para ativar o cache offline; abrir o HTML diretamente não ativa esse recurso. Use **Salvar como PDF** na janela de impressão do navegador. Em um celular que não seja o host, não exponha o servidor de homologação local para contornar isso.

Para testar as regras no Node 18+ sem dependências: `node --test core.test.cjs`.

## Escopo implementado na ordem da solicitação

1. Formulário de quatro etapas, com voltar e avançar, lista de estudantes (nome e turma individuais) e conferência antes de imprimir.
2. Relato corrido, sem metadados, rótulos ou numeração do formulário gerados no corpo. Revisão é **determinística e local** (normaliza espaços, início de parágrafo e pontuação final, sem IA); sempre editável. A ordem é fatos, ações, comunicações e desfecho. Preencha na ordem em que aconteceu e confira a sequência antes de aprovar. Informações identificáveis digitadas no relato não são reescritas automaticamente.
3. Impressão/PDF A4: data, horário e local no cabeçalho; nomes e turmas em tabela separada, com quebra de linha e cabeçalho da tabela nas continuações. Corpo corresponde ao relato aprovado. A assinatura fica depois do relato. A prévia é identificada como homologação.
4. Ditado opcional apenas quando o navegador confirma reconhecimento **no aparelho** em pt-BR com pacote já instalado. Não baixa pacote sozinho, não usa captura ou upload próprio de áudio, não chama transcrição remota. Reconhecimentos indisponíveis, falhas ou permissão negada preservam a opção de digitar. Não se deve usar voz com dados reais antes do aval institucional.
5. Rascunho conservador: só um dígito com a etapa (1 a 4) fica no armazenamento local. Não se guardam campos nem uma versão reduzida do relato. Ao retomar, os campos vêm vazios e precisam ser preenchidos de novo. Cache offline guarda apenas quatro arquivos estáticos e requer uma primeira visita online bem-sucedida. Limpeza do navegador, navegação privada ou bloqueio de armazenamento podem impedir a retomada.

O teste de navegador opcional usa Playwright e Chromium: `CHROMIUM_PATH=/caminho/do/chromium node browser.test.cjs`. O microfone é simulado nesse teste, não validado em hardware.

## Aceite antes de qualquer substituição da V1

Testar com dados fictícios no computador e no celular usados pela escola: um aluno, nomes longos, muitas linhas, várias turmas, quebras de página, edição da revisão, perda de conexão/reabertura offline e retomada sem conteúdo; validar ditado com pacote pt-BR suportado, permissão negada e cancelamento. Nenhum dado fictício deve aparecer no armazenamento ou nas solicitações de rede. Revisar o procedimento de uso e o dispositivo real com a direção e o canal institucional antes de falar em migração. O PDF exportado pelo usuário, a fila da impressora e eventuais cópias fora do app não são controlados pelo rascunho.

A branch isolada parte do primeiro commit do repositório, que contém somente regras de ignore. Isso evita copiar os recursos da V1 para a V2. Quando e se a integração for aprovada, leve apenas as alterações desta pasta; não faça merge nem deploy como parte da homologação.

## Redação jurídico-administrativa

A interface e o PDF usam terminologia de registro funcional. A revisão local padroniza expressões pontuais e mantém a autoria, os fatos e as providências informadas. A Lei Municipal nº 8.989/1979 e o Decreto Municipal nº 54.453/2013 ficam como referências consultáveis, sem enquadramento disciplinar ou citações automáticas no PDF. Para o PPP e o Regimento Escolar, o aplicativo orienta consultar a versão vigente na unidade: não copia nem publica o arquivo interno usado na V1.

A revisão aplica regras locais de ortografia, abreviações e construções frequentes em ocorrências escolares, preservando falas entre aspas. Não adivinha nomes, diagnósticos, causas ou fatos e não é um corretor geral de português. Os casos pontuais cobertos constam nos testes. Nenhum conteúdo é enviado à IA externa.

## Comparação com Gemini (somente homologação)

O site não chama o Gemini. Para comparar a qualidade do texto, `node gemini-homologacao.cjs` envia apenas um caso fictício fixo, sem ler formulário, arquivos ou entrada padrão. Requer `GEMINI_API_KEY` e `GEMINI_MODEL` de um projeto separado de teste, configurados fora do código. Não reutilize a credencial da V1. A triagem verifica um conjunto mínimo de saídas; revisão humana ainda é obrigatória. Não habilite relatos reais sem autorização institucional e revisão dos termos e dos dados que efetivamente sairiam.

### Tela de avaliação do Gemini

Execute `node homologacao-server.mjs` no lugar do servidor Python e abra `http://localhost:8765/`. Com `GEMINI_API_KEY` e `GEMINI_MODEL` definidos para o ambiente de teste, a seção de revisão envia somente o ID de um dos três exemplos fictícios. O servidor recusa texto livre e qualquer dado de ocorrência. A resposta Gemini fica separada do PDF e da revisão local. Não coloque credenciais em arquivo versionado, no navegador ou no chat. Os testes do adaptador com provedor simulado rodam com `node --test gemini-review.test.mjs`.
