# Tribo Manavi · site do clã

Site estático (HTML/CSS/JS) do clã `#2R2RV022J`. Os dados do jogo vêm ao vivo de uma
função da Vercel (`api/dados.py`), guardados por no máximo 5 min.

## Páginas

| Arquivo | O que tem |
|---|---|
| `index.html` | banner do clã, guerra agora, guerras do clã, próximos eventos, destaques, avisos |
| `entrar.html` | tag (copiar), abrir no jogo, requisitos, vagas abertas, por que entrar, botão WhatsApp do líder |
| `guerra.html` | placar, bases inimigas que faltam 3★, quem não atacou, quem atacou quem (com espelho), pontos da guerra, quem está dentro da guerra, histórico, regras |
| `liga.html` | CWL: tabela do grupo, nossas rodadas, classificação automática do bônus e regras |
| `eventos.html` | Raid, CWL, Jogos do Clã, fim da temporada (contagem regressiva), último Raid, Raids anteriores e participação |
| `membros.html` | tabela ordenável com ícone do CV, liga e doações + destaques; toque no nome abre o perfil |
| `sobre.html` | história do clã, regras, liderança (automática), FAQ, glossário |

## Como funciona

1. `js/site.js` pede `api/dados`, uma função Python da Vercel (`api/dados.py`).
2. A função roda `coletar()` de `ferramentas/atualizar_dados.py`, que busca a API oficial.
3. A Vercel guarda a resposta por 5 min, então a API do jogo é chamada no máximo
   uma vez a cada 5 min, não a cada visita. Precisa da variável `COC_TOKEN` no projeto da Vercel.
4. Se a função falhar, o site usa o `dados.json` do repositório, que o
   `.github/workflows/dados.yml` atualiza quando o GitHub roda (o agendamento dele é irregular).

Nada precisa estar instalado no seu PC.

## Partes interativas

- `js/interativo.js` e `css/interativo.css`: "Quem é você?", mapa da guerra, simulador, reserva de alvo,
  perfil, cartão do jogador, ranking do mês e conquistas.
- `api/alvos.py`: reserva de alvo. O membro confirma quem é com o código temporário do próprio jogo.
- `ferramentas/mes.py`: ranking do mês (pontos de `pontos.py`; na Liga e em guerra sem hora, só pelo resultado) e conquistas. **As regras (1000 doações, 3 guerras seguidas etc.) ficam no topo do arquivo.**
  Na virada do mês, `arquivar()` guarda o resultado final no banco (`ranking-final`): corrige até o dia 2 e depois não muda mais. O site mostra os meses nas setas e na galeria de campeões.
- `ferramentas/bonus.py`: pontos e ganhadores do bônus da Liga, 100% automático. Soma a Liga com o mês anterior (guerras normais, Raid e Jogos do Clã). **Os pontos ficam no topo do arquivo; se mudar ali, mude a tabela em `liga.html`.**
  O número de bônus é o fixo da liga (Cristal: 2) mais 1 por guerra vencida; em 30x30 o fixo dobra.
- `ferramentas/pontos.py`: pontos da guerra normal, por alvo, hora e estrelas. **Os pontos ficam no topo do arquivo; se mudar ali, mude a tabela em `guerra.html`.**
  O jogo só informa a ordem dos ataques, então o site anota o último ataque visto perto da marca de 12 horas.
- `api/marca.py`: faz essa anotação. Um agendador grátis (cron-job.org) precisa abrir `https://tribomanavi.vercel.app/api/marca` a cada 5 min.
- `ferramentas/banco.py`: conversa com o banco. Sem banco, a reserva não aparece e o ranking fica esperando; o resto funciona.
- Testar tudo no PC, com dados falsos: `python ferramentas/servidor_teste.py` e abrir http://localhost:6291
  (código do jogo no teste: `teste123`).

## Configurar (uma vez só)

1. Em **developer.clashofclans.com**, crie a conta e uma chave (Create New Key).
   No campo de IP coloque **45.79.218.79** (proxy da RoyaleAPI, que o script usa).
2. No GitHub: repositório → Settings → Secrets and variables → Actions → New repository secret.
   Nome: `COC_TOKEN`. Valor: a chave. **Nunca** cole a chave em arquivo ou chat.
3. Aba Actions → "Atualizar dados do clã" → **Run workflow** para a primeira rodada.
4. Conecte o repositório na Vercel (sem build, raiz do projeto).
5. Banco: na Vercel, projeto → **Storage** → Create Database → **Upstash for Redis** (plano grátis) → conectar ao projeto.
   As variáveis entram sozinhas. Depois: Deployments → último → **Redeploy**.

## Textos das regras

Não há mais campos `[PREENCHER`. Se uma regra mudar, ajuste em todos os lugares: `index.html` (avisos), `entrar.html` (requisitos), `sobre.html` (regras da casa e perguntas) e `liga.html` (quem joga a CWL).

## Testar sem a chave

- `index.html?exemplo` (vale em qualquer página) usa `ferramentas/exemplo.json`, que tem dados **falsos**.
- Testes do script: `python ferramentas/test_atualizar_dados.py`
- Regerar o exemplo: `python ferramentas/test_atualizar_dados.py --exemplo`

## Velocidade

- O site mostra na hora o que o aparelho guardou da última visita e troca pelos dados novos em segundos (`js/site.js`).
- Mudou `css` ou `js`? Aumente o `?v=` em **todas** as páginas: o celular guarda esses arquivos por 1 ano.
- Trocou uma imagem? Use **outro nome de arquivo**: o celular guarda as imagens por 7 dias.
- As telas usam os `.webp` pequenos; os `.png` grandes ficam só para o cartão do jogador.

## Limites conhecidos

- A API não dá os pontos do mês nos Jogos do Clã: `bonus.py` faz a diferença do total da conquista "Games Champion". O calendário de eventos é calculado pela regra do jogo.
- O GitHub pode atrasar a rodada agendada alguns minutos.
- O histórico só aparece com o registro de guerra público no jogo (está público).
- Este material não é oficial e não é endossado pela Supercell (aviso no rodapé de todas as páginas).
