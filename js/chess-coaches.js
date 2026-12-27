/* ============================================================
   Treinadores de xadrez com personalidade, avatar e voz própria.
   · PERSONAS: Scooby (golden retriever, voz felina: macia e calma), Professora Clara,
     Mestre Viktor, Bit (robô) e Vovó Dita
   · OPENINGS: aberturas e gambitos reconhecidos pelos lances (SAN)
   · compose(): transforma a análise do lance (ChessCoach.review) em fala
   · Voice: voz sintetizada do navegador (Web Speech API), uma por treinador
   ============================================================ */
(function (root) {
  'use strict';
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // ---------------- avatares (SVG 100x100; o grupo .mo é a boca que "fala") ----------------
  const AV = {
    scooby: `<svg viewBox="0 0 100 100"><ellipse cx="22" cy="46" rx="13" ry="26" fill="#b9782a" transform="rotate(14 22 46)"/><ellipse cx="78" cy="46" rx="13" ry="26" fill="#b9782a" transform="rotate(-14 78 46)"/>
      <ellipse cx="50" cy="45" rx="30" ry="32" fill="#e7aa4c"/><ellipse cx="50" cy="30" rx="18" ry="10" fill="#f0bd66" opacity=".7"/>
      <ellipse cx="50" cy="66" rx="20" ry="16" fill="#f6d9a3"/><circle cx="38" cy="43" r="4.6" fill="#2b1a0c"/><circle cx="62" cy="43" r="4.6" fill="#2b1a0c"/><circle cx="39.5" cy="41.5" r="1.5" fill="#fff"/><circle cx="63.5" cy="41.5" r="1.5" fill="#fff"/>
      <path d="M33 35 q5 -4 10 0 M57 35 q5 -4 10 0" stroke="#9a5d1c" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="50" cy="58" rx="7.5" ry="5.5" fill="#1d120a"/><ellipse cx="48" cy="56.5" rx="2.4" ry="1.4" fill="#fff" opacity=".5"/>
      <g class="mo"><path d="M41 66 q9 8 18 0" stroke="#5a3412" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M46 69 q4 11 8 0 z" fill="#f2788f"/></g>
      <circle cx="50" cy="88" r="5" fill="#d83b3b"/><rect x="38" y="84" width="24" height="4" rx="2" fill="#d83b3b"/></svg>`,
    clara: `<svg viewBox="0 0 100 100"><circle cx="50" cy="20" r="12" fill="#5a3825"/><ellipse cx="50" cy="52" rx="27" ry="30" fill="#5a3825"/>
      <ellipse cx="50" cy="54" rx="22" ry="26" fill="#f1c7a5"/><path d="M28 44 q22 -24 44 0 q-10 -8 -22 -8 q-12 0 -22 8z" fill="#5a3825"/>
      <circle cx="41" cy="52" r="7" fill="none" stroke="#2f3b55" stroke-width="2.2"/><circle cx="59" cy="52" r="7" fill="none" stroke="#2f3b55" stroke-width="2.2"/><path d="M48 52 h4" stroke="#2f3b55" stroke-width="2"/>
      <circle cx="41" cy="52" r="2.2" fill="#2b1a0c"/><circle cx="59" cy="52" r="2.2" fill="#2b1a0c"/><circle cx="36" cy="63" r="3.5" fill="#f3a0a0" opacity=".6"/><circle cx="64" cy="63" r="3.5" fill="#f3a0a0" opacity=".6"/>
      <g class="mo"><path d="M43 68 q7 6 14 0" stroke="#b0475a" stroke-width="2.4" fill="#c7586b" stroke-linecap="round"/></g>
      <path d="M30 90 q20 -12 40 0 v10 h-40z" fill="#3f6ad8"/></svg>`,
    viktor: `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="48" rx="26" ry="30" fill="#e8b98f"/><path d="M26 44 q0 -26 24 -26 q24 0 24 26 q-4 -16 -24 -16 q-20 0 -24 16z" fill="#c9cdd3" opacity=".55"/>
      <path d="M33 39 l13 3 M67 39 l-13 3" stroke="#3a3a3a" stroke-width="3.4" stroke-linecap="round"/><circle cx="40" cy="47" r="2.6" fill="#1b1b1b"/><circle cx="60" cy="47" r="2.6" fill="#1b1b1b"/>
      <path d="M48 50 q2 8 -1 11" stroke="#b78a63" stroke-width="2" fill="none"/>
      <path d="M26 56 q4 30 24 32 q20 -2 24 -32 q-8 6 -24 6 q-16 0 -24 -6z" fill="#8d8f94"/><g class="mo"><path d="M43 66 h14" stroke="#5a3c2a" stroke-width="3" stroke-linecap="round"/></g>
      <path d="M38 61 q12 -5 24 0" stroke="#6f7177" stroke-width="3" fill="none"/></svg>`,
    bit: `<svg viewBox="0 0 100 100"><line x1="50" y1="10" x2="50" y2="22" stroke="#7b8ca3" stroke-width="3"/><circle cx="50" cy="9" r="5" fill="#ff5d5d"/>
      <rect x="20" y="22" width="60" height="56" rx="14" fill="#a9bdd2" stroke="#5c6f86" stroke-width="3"/><rect x="27" y="32" width="46" height="22" rx="8" fill="#1d2a3c"/>
      <circle cx="40" cy="43" r="5" fill="#2ff3ff"/><circle cx="60" cy="43" r="5" fill="#2ff3ff"/><rect x="14" y="40" width="6" height="16" rx="3" fill="#7b8ca3"/><rect x="80" y="40" width="6" height="16" rx="3" fill="#7b8ca3"/>
      <g class="mo"><rect x="36" y="61" width="28" height="9" rx="3" fill="#1d2a3c"/><path d="M41 61 v9 M46 61 v9 M51 61 v9 M56 61 v9 M61 61 v9" stroke="#2ff3ff" stroke-width="1.6"/></g>
      <rect x="32" y="80" width="36" height="14" rx="5" fill="#7b8ca3"/></svg>`,
    vovo: `<svg viewBox="0 0 100 100"><circle cx="50" cy="20" r="11" fill="#d9d9df"/><ellipse cx="50" cy="50" rx="28" ry="28" fill="#d9d9df"/>
      <ellipse cx="50" cy="55" rx="22" ry="25" fill="#f3cfb2"/><path d="M28 48 q22 -22 44 0 q-10 -10 -22 -10 q-12 0 -22 10z" fill="#e6e6ec"/>
      <circle cx="41" cy="53" r="6.5" fill="#fff" fill-opacity=".25" stroke="#b07a3c" stroke-width="2"/><circle cx="59" cy="53" r="6.5" fill="#fff" fill-opacity=".25" stroke="#b07a3c" stroke-width="2"/>
      <path d="M38 53 q3 -2 6 0 M56 53 q3 -2 6 0" stroke="#3b2a1a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="35" cy="64" r="4" fill="#f08a96" opacity=".6"/><circle cx="65" cy="64" r="4" fill="#f08a96" opacity=".6"/>
      <g class="mo"><path d="M42 68 q8 7 16 0" stroke="#a64d5c" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>
      <path d="M28 92 q22 -14 44 0 v8 h-44z" fill="#9b5fc0"/><circle cx="50" cy="86" r="3" fill="#fff"/></svg>`
  };

  // ---------------- personalidades ----------------
  const PERSONAS = [
    {
      id: 'scooby', name: 'Scooby', title: 'Golden retriever treinador', color: '#e7aa4c', voice: { piper: 'helena', play: .94, fx: 'velvet', len: 1.15, ns: .5, nw: .6, gap: 170, calm: true, pitch: .92, rate: .9, pref: 'female' },
      desc: 'Brincalhão no texto, com voz macia e calma. Fareja bons lances.',
      hi: ['Au au! Eu sou o Scooby, seu treinador de quatro patas. Vamos farejar bons lances juntos, {nome}?', 'Oi, {nome}! Scooby na área. Prometo não roer as peças. Bora jogar?', 'Au! Tô abanando o rabo aqui. Mostra o que você sabe, {nome}!'],
      grade: {
        best: ['Au au au! Lance perfeito, {nome}!', 'Que faro! Esse é exatamente o lance que eu teria farejado.', 'Uau! Mereceu um biscoito: melhor lance!'],
        book: ['Au! Isso é teoria pura, coisa de mestre.', 'Esse lance eu conheço de cor: é livro de abertura!', 'Abanei o rabo: lance clássico!'],
        excellent: ['Muito bom, {nome}! Quase perfeito.', 'Au! Excelente lance.', 'Gostei! Faro afiado.'],
        good: ['Bom lance, mas meu focinho sentiu algo melhor.', 'Tá valendo, mas dava pra caçar um osso maior.', 'Ok, ok... jogável, mas tinha coisa melhor.'],
        inaccuracy: ['Hmm... meu nariz coçou com esse lance.', 'Opa, uma imprecisão. Nada grave, mas fica esperto.', 'Ih, esse lance deixou um cheirinho de problema.'],
        mistake: ['Auuu... isso foi um erro, {nome}.', 'Xi! Esse lance cavou um buraco no seu quintal.', 'Ops! Errou o caminho do parque.'],
        blunder: ['Au au! Erro grave! Alerta de osso roubado!', 'Ai, ai... esse lance fez o Scooby esconder o focinho com as patas.', 'Socorro! Esse lance foi um desastre, {nome}.']
      },
      better: ['Eu teria jogado {melhor}.', 'Meu faro dizia {melhor}.', 'O osso estava em {melhor}!'],
      opening: ['Farejei {a_abertura}!', 'Isso aí é {a_abertura}, au!'],
      gambit: ['Um gambito! Você entrega material pra ganhar tempo e ataque. Corajoso!', 'Gambito à vista! Coragem de cão de guarda!'],
      nextGambit: ['Psiu: dessa posição dá pra entrar no {gambito}.'],
      myMove: ['Minha vez: peguei a bolinha e joguei {lance}.', 'Joguei {lance}, au!'],
      end: { win: 'Au au! Você venceu! Toca aqui... digo, toca a pata!', lose: 'Venci essa! Mas você jogou com garra. Revanche?', draw: 'Empate! Dividimos o osso.' },
      tips: { open: ['Dica do Scooby: cavalo antes do bispo, e faz o roque cedo!', 'Dica do Scooby: ocupa o centro, que é lá que mora a comida!'], mid: ['Dica do Scooby: antes de cada lance, fareja o que o adversário está ameaçando.', 'Dica do Scooby: peça parada é peça triste. Coloca todas pra brincar!'], end: ['Dica do Scooby: no final, o rei vira cão de guarda. Traz ele pro centro!'] },
      tail: [' Au!', ' Woof!', '', '']
    },
    {
      id: 'clara', name: 'Professora Clara', title: 'Professora paciente', color: '#3f6ad8', voice: { piper: null, pitch: 1.03, rate: 1, pref: 'female' },
      desc: 'Explica cada lance com calma e didática.',
      hi: ['Olá, {nome}! Sou a professora Clara. Vou comentar cada lance seu com calma. Vamos aprender juntos?', 'Bem-vindo à aula, {nome}. Jogue com tranquilidade: eu explico tudo pelo caminho.'],
      grade: {
        best: ['Perfeito! É exatamente o lance que eu ensinaria.', 'Excelente escolha, {nome}. Esse é o melhor lance.', 'Muito bem! Você encontrou o melhor lance da posição.'],
        book: ['Muito bem: esse é um lance de teoria.', 'Correto! É assim que os livros recomendam.', 'Lance clássico, estudado há gerações.'],
        excellent: ['Ótimo lance, quase perfeito.', 'Muito bom! A diferença para o melhor é mínima.', 'Excelente, continue assim.'],
        good: ['Bom lance, mas vamos ver uma alternativa melhor.', 'Jogável, porém há algo mais preciso.', 'Não está errado, mas podemos melhorar.'],
        inaccuracy: ['Uma pequena imprecisão. Vamos entender por quê.', 'Cuidado: esse lance perde um pouco da sua vantagem.', 'Hum, existe um caminho mais eficiente.'],
        mistake: ['Esse lance é um erro. Vamos analisar com calma.', 'Atenção, {nome}: esse lance prejudica sua posição.', 'Erro. Mas é errando que se aprende.'],
        blunder: ['Erro grave! Pare um instante e observe o tabuleiro inteiro.', 'Esse lance custa caro. Vamos ver o que aconteceu.', 'Esse foi um erro sério, mas vamos aprender com ele.']
      },
      better: ['O melhor lance era {melhor}.', 'Eu recomendaria {melhor}.', 'Prefira {melhor} numa próxima vez.'],
      opening: ['Estamos {na_abertura}.', 'Reconheço {a_abertura}.'],
      gambit: ['Isso é um gambito: você oferece material em troca de desenvolvimento rápido e iniciativa.', 'Gambito! Lembre-se: use o tempo ganho para atacar.'],
      nextGambit: ['Repare: desta posição é possível chegar ao {gambito}.'],
      myMove: ['Respondo com {lance}.', 'Eu jogo {lance}.'],
      end: { win: 'Parabéns, {nome}! Vitória merecida.', lose: 'Fim de partida. Revise os erros e tente de novo.', draw: 'Empate! Uma partida equilibrada.' },
      tips: { open: ['Lembre-se: controle o centro, desenvolva as peças e faça o roque.', 'Na abertura, evite mover a mesma peça duas vezes sem motivo.'], mid: ['No meio-jogo, procure alvos fracos e coordene suas peças.', 'Antes de atacar, verifique se o seu rei está seguro.'], end: ['No final, ative o rei e empurre os peões passados.'] },
      tail: ['']
    },
    {
      id: 'viktor', name: 'Mestre Viktor', title: 'Grão-mestre exigente', color: '#8d8f94', voice: { piper: 'jeff', play: .96, fx: 'warm', pitch: .88, rate: .95, pref: 'male' },
      desc: 'Sério, direto e exigente. Elogio só quando merece.',
      hi: ['Sou o mestre Viktor. Não aceito lances preguiçosos. Comece.', 'Hm. Vamos ver se você pensa antes de mexer as peças, {nome}.'],
      grade: {
        best: ['Correto.', 'Melhor lance. Continue.', 'Preciso. É assim que se joga.'],
        book: ['Teoria. Aceitável.', 'Lance de livro. Bom.', 'Conhece a teoria. Ótimo.'],
        excellent: ['Muito bom.', 'Forte.', 'Quase perfeito.'],
        good: ['Razoável. Havia melhor.', 'Aceitável, mas impreciso.', 'Serve. Mas não é o ideal.'],
        inaccuracy: ['Impreciso.', 'Fraco. Pense mais.', 'Isso não é o que um mestre jogaria.'],
        mistake: ['Erro.', 'Errado. Concentre-se.', 'Ruim. Muito ruim.'],
        blunder: ['Erro grave. Inaceitável.', 'Catástrofe. Olhe o tabuleiro inteiro!', 'Isso perde a partida. Não repita.']
      },
      better: ['Correto era {melhor}.', 'Jogue {melhor}.', 'O lance era {melhor}.'],
      opening: ['{abertura}.', 'Isso é {a_abertura}. Conheça suas ideias.'],
      gambit: ['Gambito. Só vale se você atacar com energia.', 'Gambito. Sem medo, mas com precisão.'],
      nextGambit: ['Desta posição existe o {gambito}. Estude.'],
      myMove: ['Minha resposta: {lance}.', '{lance}.'],
      end: { win: 'Você venceu. Bom trabalho.', lose: 'Perdeu. Estude e volte.', draw: 'Empate. Aceitável.' },
      tips: { open: ['Desenvolva. Roque. Centro. Nessa ordem.'], mid: ['Procure as ameaças do adversário antes das suas.'], end: ['Rei ativo. Peões passados. Simples.'] },
      tail: ['']
    },
    {
      id: 'bit', name: 'Bit', title: 'Robô calculista', color: '#2ff3ff', voice: { piper: 'cadu', play: 1.04, fx: 'robot', pitch: 1.12, rate: 1.05, pref: 'male' },
      desc: 'Fala em números, porcentagens e alertas.',
      hi: ['Inicializando treinador Bit. Olá, humano {nome}. Análise de lances ativada.', 'Bip bop! Sou o Bit. Vou calcular cada lance seu.'],
      grade: {
        best: ['Lance ótimo detectado. Precisão de cem por cento.', 'Bip! Correspondência total com o melhor lance.', 'Processando... resultado: excelente decisão.'],
        book: ['Lance encontrado no banco de dados de aberturas.', 'Bip! Teoria confirmada.', 'Registro de abertura reconhecido.'],
        excellent: ['Precisão de {acc} por cento. Muito bom.', 'Lance eficiente. Bip!', 'Desvio mínimo do ideal.'],
        good: ['Precisão de {acc} por cento. Há otimização possível.', 'Lance funcional, mas não ótimo.', 'Bip. Existe alternativa superior.'],
        inaccuracy: ['Alerta amarelo: imprecisão detectada.', 'Precisão de {acc} por cento. Ajuste recomendado.', 'Bip bop... cálculo abaixo do ideal.'],
        mistake: ['Alerta laranja: erro detectado.', 'Erro de processamento no lance {lance}.', 'A avaliação caiu. Recalibre, humano.'],
        blunder: ['Alerta vermelho! Erro crítico!', 'Erro fatal de sistema! O lance {lance} compromete a partida.', 'Bip bip bip! Falha grave detectada.']
      },
      better: ['Lance recomendado: {melhor}.', 'Melhor saída calculada: {melhor}.', 'Sugestão do algoritmo: {melhor}.'],
      opening: ['Abertura identificada: {abertura}.'],
      gambit: ['Gambito detectado: sacrifício de material por iniciativa. Risco calculado.'],
      nextGambit: ['Rota alternativa disponível: {gambito}.'],
      myMove: ['Executando {lance}.', 'Meu cálculo escolheu {lance}.'],
      end: { win: 'Vitória humana registrada. Parabéns.', lose: 'Vitória da máquina. Reinicie e tente novamente.', draw: 'Empate. Equilíbrio perfeito.' },
      tips: { open: ['Dado útil: controlar o centro aumenta a mobilidade das peças.'], mid: ['Dado útil: peças coordenadas valem mais do que peças isoladas.'], end: ['Dado útil: no final, o rei vale como uma peça de ataque.'] },
      tail: ['', ' Bip.']
    },
    {
      id: 'vovo', name: 'Vovó Dita', title: 'Avó carinhosa', color: '#9b5fc0', voice: { piper: null, pitch: 1.08, rate: .9, pref: 'female' },
      desc: 'Carinhosa, cheia de conselhos e ditados.',
      hi: ['Ai, que bom te ver, {nome}! Sou a vovó Dita. Senta aqui que a vovó te ensina xadrez.', 'Oi, meu bem! Pega um bolinho e vamos jogar com calma.'],
      grade: {
        best: ['Que orgulho, meu bem! Lance perfeito.', 'Ah, isso é que é neto esperto! Melhor lance.', 'Lindo! A vovó bateu palmas.'],
        book: ['Esse lance é das antigas, bem como seu avô jogava!', 'Isso é teoria, meu bem. Muito bem.', 'Clássico, igual receita de família.'],
        excellent: ['Muito bem, querido!', 'Que lance bonito!', 'Assim que eu gosto.'],
        good: ['Tá bom, meu bem, mas dava pra caprichar mais.', 'Hum, não é ruim, mas tinha coisa melhor.', 'Quase, querido, quase.'],
        inaccuracy: ['Ih, meu bem, devagar com o andor.', 'Cuidado, querido, esse lance não foi dos melhores.', 'Hum, a vovó faria diferente.'],
        mistake: ['Ai, ai, ai, meu bem... isso foi um erro.', 'Ops! Errou, mas a vovó te ajuda.', 'Ai, querido, olha o que aconteceu.'],
        blunder: ['Minha Nossa Senhora! Que erro, meu bem!', 'Ai, coração da vovó! Esse lance foi feio.', 'Credo! Esse lance deixou tudo desprotegido.']
      },
      better: ['A vovó jogaria {melhor}.', 'Experimenta {melhor} da próxima vez, meu bem.', 'Olha, {melhor} era o caminho.'],
      opening: ['Isso é {a_abertura}, meu bem!', 'Ah, {a_abertura}! Que saudade.'],
      gambit: ['Um gambito! Quem não arrisca não petisca, né, meu bem?', 'Gambito, que ousadia! Agora tem que atacar.'],
      nextGambit: ['Olha só, meu bem: daqui dá pra cair no {gambito}.'],
      myMove: ['A vovó joga {lance}.', 'Deixa eu ver... {lance}.'],
      end: { win: 'Ganhou da vovó! Que orgulho, meu bem!', lose: 'A vovó ganhou dessa vez. Mais um joguinho?', draw: 'Empatamos! Bem equilibrado, que nem bolo de fubá.' },
      tips: { open: ['Conselho de vovó: primeiro arruma a casa. Tira as peças e faz o roque.'], mid: ['Conselho de vovó: não deixa nada desprotegido, viu?'], end: ['Conselho de vovó: no final, o rei sai de casa e vai trabalhar.'] },
      tail: ['', ' Viu, meu bem?']
    }
  ];

  // ---------------- aberturas e gambitos (lances em SAN, do começo da partida) ----------------
  const G = true;
  const OPENINGS = [
    ['e4', 'Abertura do Peão do Rei'], ['d4', 'Abertura do Peão da Dama'], ['c4', 'Abertura Inglesa'], ['Nf3', 'Abertura Réti'], ['f4', 'Abertura Bird'], ['b3', 'Abertura Larsen'], ['g3', 'Abertura com Fianqueto do Rei'],
    ['e4 e5', 'Jogo Aberto'], ['e4 c5', 'Defesa Siciliana'], ['e4 e6', 'Defesa Francesa'], ['e4 c6', 'Defesa Caro-Kann'], ['e4 d5', 'Defesa Escandinava'], ['e4 d6', 'Defesa Pirc'], ['e4 Nf6', 'Defesa Alekhine'], ['e4 g6', 'Defesa Moderna'],
    ['e4 e5 Nf3', 'Abertura do Cavalo do Rei'], ['e4 e5 f4', 'Gambito do Rei', G], ['e4 e5 f4 exf4', 'Gambito do Rei Aceito', G], ['e4 e5 f4 Bc5', 'Gambito do Rei Recusado', G],
    ['e4 e5 Nc3', 'Partida Vienense'], ['e4 e5 Nc3 Nf6 f4', 'Gambito Vienense', G], ['e4 e5 Bc4', 'Abertura do Bispo'], ['e4 e5 d4', 'Abertura Central'], ['e4 e5 d4 exd4 c3', 'Gambito Dinamarquês', G],
    ['e4 e5 Nf3 Nf6', 'Defesa Petrov'], ['e4 e5 Nf3 d6', 'Defesa Philidor'], ['e4 e5 Nf3 f5', 'Gambito Letão', G], ['e4 e5 Nf3 d5', 'Contragambito Elefante', G],
    ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez (Espanhola)'], ['e4 e5 Nf3 Nc6 Bb5 a6', 'Ruy Lopez, Defesa Morphy'], ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'Ruy Lopez, Defesa Berlinense'],
    ['e4 e5 Nf3 Nc6 Bc4', 'Partida Italiana'], ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'Giuoco Piano'], ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'Gambito Evans', G], ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Defesa dos Dois Cavalos'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', 'Ataque do Cavalo em g5 (Dois Cavalos)'], ['e4 e5 Nf3 Nc6 Bc4 Nf6 d4', 'Gambito Escocês dos Dois Cavalos', G],
    ['e4 e5 Nf3 Nc6 d4', 'Partida Escocesa'], ['e4 e5 Nf3 Nc6 d4 exd4 c3', 'Gambito Göring', G], ['e4 e5 Nf3 Nc6 d4 exd4 Bc4', 'Gambito Escocês', G],
    ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Partida dos Quatro Cavalos'], ['e4 e5 Nf3 Nc6 c3', 'Abertura Ponziani'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Siciliana Najdorf'], ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'Siciliana Dragão'], ['e4 c5 Nc3', 'Siciliana Fechada'], ['e4 c5 c3', 'Siciliana Alapin'],
    ['e4 c5 d4 cxd4 c3', 'Gambito Smith-Morra', G], ['e4 c5 b4', 'Gambito da Ala', G], ['e4 e6 d4 d5', 'Defesa Francesa'], ['e4 c6 d4 d5', 'Defesa Caro-Kann'], ['e4 d5 exd5 Qxd5', 'Escandinava com Dxd5'],
    ['d4 d5', 'Jogo Fechado'], ['d4 d5 c4', 'Gambito da Dama', G], ['d4 d5 c4 dxc4', 'Gambito da Dama Aceito', G], ['d4 d5 c4 e6', 'Gambito da Dama Recusado', G], ['d4 d5 c4 c6', 'Defesa Eslava'],
    ['d4 d5 c4 Nc6', 'Defesa Chigorin'], ['d4 d5 c4 e5', 'Contragambito Albin', G], ['d4 d5 e4', 'Gambito Blackmar-Diemer', G], ['d4 d5 Bf4', 'Sistema Londres'], ['d4 Nf6 Bf4', 'Sistema Londres'],
    ['d4 Nf6', 'Defesas Indianas'], ['d4 Nf6 c4 g6', 'Defesa Índia do Rei'], ['d4 Nf6 c4 g6 Nc3 d5', 'Defesa Grünfeld'], ['d4 Nf6 c4 e6 Nc3 Bb4', 'Defesa Nimzo-Índia'], ['d4 Nf6 c4 e6 Nf3 b6', 'Defesa Índia da Dama'],
    ['d4 Nf6 c4 c5 d5 b5', 'Gambito Benko', G], ['d4 Nf6 c4 e5', 'Gambito Budapeste', G], ['d4 f5', 'Defesa Holandesa'], ['d4 f5 e4', 'Gambito Staunton', G],
    ['c4 e5', 'Inglesa (Siciliana Invertida)'], ['f4 e5', 'Gambito From', G], ['e4 e5 Qh5', 'Saída precoce da dama'], ['e4 e5 Bc4 Nc6 Qh5', 'Tentativa do Mate do Pastor'], ['f3 e5 g4', 'Caminho do Mate do Louco']
  ].map(([m, name, gambit]) => ({ moves: m.split(' '), name, gambit: !!gambit }));
  const norm = s => String(s).replace(/[+#!?]/g, '');
  /** prev: lances (SAN) antes; played: lance jogado agora */
  function openingInfo(prev, played) {
    const seq = prev.concat([played]).map(norm);
    let named = null;
    OPENINGS.forEach(L => { if (L.moves.length <= seq.length && L.moves.every((m, i) => m === seq[i]) && (!named || L.moves.length > named.moves.length)) named = L; });
    const next = OPENINGS.filter(L => L.gambit && L.moves.length > seq.length && seq.every((m, i) => L.moves[i] === m)).sort((a, b) => a.moves.length - b.moves.length)[0];
    return { name: named ? named.name : '', gambit: !!(named && named.gambit), isNew: !!(named && named.moves.length === seq.length), nextGambit: next ? next.name : '', nextMove: next ? next.moves[seq.length] : '' };
  }

  // ---------------- composição das falas ----------------
  const masc = n => /^(Gambito|Contragambito|Ataque|Sistema|Jogo|Giuoco|Mate|Caminho)/.test(n || '');
  const art = n => (n ? (masc(n) ? 'o ' : 'a ') + n : '');
  const na = n => (n ? (masc(n) ? 'no ' : 'na ') + n : '');
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] != null ? v[k] : ''));
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const ensureDot = s => (/[.!?]$/.test(s) ? s : s + '.');
  /** rv: ChessCoach.review; ctx: {E, name, open: openingInfo, phase, moveNo, said: Set} -> {text, speak, mood} */
  function compose(P, rv, ctx) {
    const C = root.ChessCoach, E = ctx.E, sqn = s => E.sqName(s), f = rv.fp;
    const ab = ctx.open && ctx.open.name;
    const v = { nome: ctx.name, lance: rv.playedSan, melhor: rv.bestSan, acc: rv.acc, abertura: ab, a_abertura: art(ab), na_abertura: na(ab), gambito: ctx.open && ctx.open.nextGambit };
    const parts = [], spoken = [];
    const opener = fill(pick(P.grade[rv.grade] || P.grade.good), v); parts.push(opener); spoken.push(opener);
    // o que o lance fez (peças e casas reais do tabuleiro)
    let desc;
    if (f.castle) desc = `Você fez o roque (${rv.playedSan}).`;
    else if (f.capType) desc = `Você jogou ${rv.playedSan}: ${C.GEN[f.t]} saiu de ${sqn(f.from)} e capturou ${C.GEN[f.capType]} em ${sqn(f.to)}.`;
    else desc = `Você jogou ${rv.playedSan}: ${C.GEN[f.t]} foi de ${sqn(f.from)} para ${sqn(f.to)}.`;
    parts.push(desc);
    const good = (rv.why || []).filter(x => !/^mantém a melhor/.test(x));
    if (good.length) { const s = ensureDot(cap(`${C.GEN[f.t]} ${good.slice(0, 2).join(' e ')}`).replace(/^(O|A) (peão|cavalo|bispo|torre|dama|rei) (faz o roque)/, 'Esse lance $3')); parts.push(s); if (rv.grade === 'best' || rv.grade === 'excellent' || rv.grade === 'book') spoken.push(s); }
    if (f.hits && f.hits.length && !f.fork && !f.capType) { const hx = f.hits.filter(x => x.t !== 1).slice(0, 2); if (hx.length) parts.push(`Agora ${C.GEN[f.t]} mira ${hx.map(x => C.GEN[x.t] + ' em ' + sqn(x.sq)).join(' e ')}.`); }
    if (f.passed) parts.push(`Esse peão em ${sqn(f.to)} é um peão passado: nenhum peão adversário pode barrá-lo. Empurre-o com apoio!`);
    // problemas e o lance melhor
    (rv.bad || []).slice(0, 2).forEach((b, i) => {
      const s = ensureDot(/^o adversário/.test(b) ? cap('depois disso, ' + b) : cap('esse lance ' + b));
      parts.push(s); if (i === 0) spoken.push(s);
    });
    if (rv.bestSan && rv.bestSan !== rv.playedSan && ['good', 'inaccuracy', 'mistake', 'blunder'].includes(rv.grade)) {
      const why = rv.evalNum < -29000 && rv.bestScore > -29000 ? 'evita o xeque-mate' : (rv.whyBest || []).filter(x => !/^mantém a melhor/.test(x))[0];
      const s = fill(pick(P.better), v) + (why ? ` Ele ${why}.` : '');
      parts.push(s); spoken.push(s);
    }
    // abertura / gambito
    const op = ctx.open;
    if (op && op.isNew && op.name && !ctx.said.has(op.name)) {
      ctx.said.add(op.name);
      const s = fill(pick(P.opening), v) + (op.gambit ? ' ' + pick(P.gambit) : '');
      parts.push(s); spoken.push(s);
    } else if (op && op.nextGambit && !ctx.said.has('n:' + op.nextGambit) && rv.moveNo <= 6) {
      ctx.said.add('n:' + op.nextGambit); parts.push(fill(pick(P.nextGambit), v));
    }
    // material
    if (typeof f.matDiff === 'number' && Math.abs(f.matDiff) >= 2 && (f.capType || rv.grade === 'blunder')) parts.push(f.matDiff > 0 ? `Você está ${f.matDiff} ponto(s) de material à frente.` : `Você está ${-f.matDiff} ponto(s) de material atrás.`);
    // dica da fase de jogo (de vez em quando)
    if (ctx.moveNo % 4 === 0 && P.tips[ctx.phase]) parts.push(pick(P.tips[ctx.phase]));
    const tail = pick(P.tail || ['']);
    const mood = ['best', 'book', 'excellent'].includes(rv.grade) ? 'happy' : ['mistake', 'blunder'].includes(rv.grade) ? 'sad' : 'neutral';
    return { text: parts.join(' ') + tail, speak: spoken.slice(0, 3).join(' ') + tail, mood };
  }
  /** comentário curto do treinador sobre o PRÓPRIO lance */
  function myMove(P, E, pos, move, san, prev) {
    const C = root.ChessCoach;
    const f = C.features(E, pos, move), why = C.whyGood(E, f, san, pos).filter(x => !/^mantém a melhor/.test(x))[0];
    const op = openingInfo(prev, san);
    let s = fill(pick(P.myMove), { lance: san });
    if (why) s += ` Ele ${why}.`;
    if (op.isNew && op.name) s += ` (${op.name})`;
    return s;
  }
  const phaseOf = (moveNo, pieces) => (moveNo <= 10 ? 'open' : pieces <= 12 ? 'end' : 'mid');

  const PN = { K: 'rei', Q: 'dama', R: 'torre', B: 'bispo', N: 'cavalo' };
  /** "Nxe5+" -> "cavalo toma em e5, xeque" (só para a voz) */
  function sanToSpeech(text) {
    return String(text).replace(/\b(O-O-O|O-O)([+#]?)/g, (_, c, x) => (c === 'O-O' ? 'roque pequeno' : 'roque grande') + (x === '#' ? ', xeque-mate' : x ? ', xeque' : ''))
      .replace(/\b([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])(=([QRBN]))?([+#]?)/g, (_, p, dis, x, to, _p, pr, ck) => `${PN[p]} ${x ? 'toma em ' : 'para '}${to}${pr ? ', promove a ' + PN[pr] : ''}${ck === '#' ? ', xeque-mate' : ck ? ', xeque' : ''}`)
      .replace(/\b([a-h])x([a-h][1-8])(=([QRBN]))?([+#]?)/g, (_, f, to, _p, pr, ck) => `peão de ${f} toma em ${to}${pr ? ', promove a ' + PN[pr] : ''}${ck === '#' ? ', xeque-mate' : ck ? ', xeque' : ''}`)
      .replace(/\b([a-h][1-8])=([QRBN])([+#]?)/g, (_, to, pr, ck) => `${to}, promove a ${PN[pr]}${ck === '#' ? ', xeque-mate' : ck ? ', xeque' : ''}`)
      .replace(/\b([a-h][1-8])([+#])/g, (_, to, ck) => `${to}${ck === '#' ? ', xeque-mate' : ', xeque'}`);
  }

  /** a voz calma do Scooby não late: os latidos ficam só no texto da tela */
  function noBark(t) {
    return t.replace(/,\s*(?:au+|woof)(?:\s+au+)*\s*(?=[!.…?])/gi, '').replace(/(^|[^\p{L}])(?:au+|woof)(?:\s+(?:au+|woof))*(?!\p{L})\s*[!.…,]*/giu, '$1').replace(/\s+/g, ' ').trim();
  }

  // ---------------- voz ----------------
  /** vozes neurais do Piper (código aberto) em português do Brasil */
  const PIPER = {
    faber: { id: 'pt_BR-faber-medium', name: 'Faber', mb: 63 },
    jeff: { id: 'pt_BR-jeff-medium', name: 'Jeff', mb: 63 },
    cadu: { id: 'pt_BR-cadu-medium', name: 'Cadu', mb: 63 },
    helena: { id: 'pt_BR-helena-medium', name: 'Helena', mb: 63 },
    edresson: { id: 'pt_BR-edresson-low', name: 'Edresson', mb: 63 }
  };
  const Voice = {
    on: true, voices: [], tok: 0, stored: new Set(), loading: {}, listeners: new Set(),
    init() {
      if (root.speechSynthesis) {
        const load = () => { Voice.voices = root.speechSynthesis.getVoices() || []; };
        load(); try { root.speechSynthesis.onvoiceschanged = load; } catch (e) { /* ok */ }
      }
      // descobre quais vozes naturais já estão baixadas (sem baixar nada)
      if (this.workerOk()) this.post({ type: 'stored' });
    },
    workerOk() { return typeof Worker !== 'undefined' && typeof root.document !== 'undefined' && typeof caches !== 'undefined' && typeof BigInt64Array !== 'undefined'; },
    worker() {
      if (this.w || this.wFailed) return this.w;
      try {
        this.w = new Worker('js/tts-worker.js?v=20261227f', { type: 'module' });
        this.w.onmessage = e => this.onMsg(e.data);
        this.w.onerror = () => { this.wFailed = true; this.w = null; this.emit(); };
      } catch (e) { this.wFailed = true; }
      return this.w;
    },
    post(m) { const w = this.worker(); if (w) w.postMessage(m); },
    pending: new Map(), nid: 0,
    onMsg(d) {
      if (d.type === 'stored') { (d.list || []).forEach(v => this.stored.add(v)); this.emit(); }
      else if (d.type === 'progress') { this.loading[d.voiceId] = d.total ? d.loaded / d.total : 0; this.emit(); }
      else if (d.type === 'ready') { delete this.loading[d.voiceId]; this.stored.add(d.voiceId); this.emit(); }
      else if (d.type === 'audio' || d.type === 'error') {
        if (d.type === 'error' && d.voiceId && this.loading[d.voiceId] != null) { delete this.loading[d.voiceId]; this.loadErr = d.msg; this.emit(); }
        const p = this.pending.get(d.id); if (p) { this.pending.delete(d.id); p(d); }
      }
    },
    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
    emit() { this.listeners.forEach(f => { try { f(); } catch (e) { /* ok */ } }); },
    /** situação da voz natural de um treinador: 'female' | 'ready' | 'loading' | 'missing' | 'unsupported' */
    status(P) {
      const k = P.voice.piper; if (!k) return 'female';
      if (!this.workerOk() || this.wFailed) return 'unsupported';
      const id = PIPER[k].id;
      if (this.stored.has(id)) return 'ready';
      if (this.loading[id] != null) return 'loading';
      return 'missing';
    },
    progress(P) { const k = P.voice.piper; return k ? (this.loading[PIPER[k].id] || 0) : 0; },
    download(P) { const k = P.voice.piper; if (!k) return; const id = PIPER[k].id; this.loading[id] = 0; this.loadErr = ''; this.emit(); this.post({ type: 'load', voiceId: id }); },
    synth(voiceId, text, opt) { const t = (root.performance || Date).now(); return new Promise(res => { const id = ++this.nid; this.pending.set(id, d => { d.ms = (root.performance || Date).now() - t; res(d); }); this.post({ type: 'speak', id, voiceId, text, opt }); }); },
    // ---- voz do aparelho (reserva): prefere as vozes "naturais"/neurais do sistema ----
    pickVoice(pref) {
      const pt = this.voices.filter(v => /^pt/i.test(v.lang));
      const br = pt.filter(v => /BR/i.test(v.lang));
      const pool = br.length ? br : pt;
      if (!pool.length) return null;
      const natural = v => /natural|neural|online|premium|enhanced|google/i.test(v.name);
      const male = /daniel|antonio|ant[oô]nio|felipe|ricardo|thiago|jo[aã]o|male|masculin|eduardo|paulo|duarte|donato|fabio|humberto|julio|nicolau|valerio/i, female = /maria|francisca|luciana|helo[ií]sa|fernanda|vit[oó]ria|female|feminin|leila|raquel|joana|camila|brenda|elza|giovanna|leticia|manuela|thalita|yara|google portugu/i;
      const score = v => (natural(v) ? 10 : 0) + (pref === 'male' && male.test(v.name) ? 5 : 0) + (pref === 'female' && female.test(v.name) ? 5 : 0) + (v.localService ? 0 : 1);
      return pool.slice().sort((a, b) => score(b) - score(a))[0];
    },
    browserSpeak(text, P, hooks) {
      if (!root.speechSynthesis) { hooks.end && hooks.end(); return; }
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'pt-BR'; const vc = this.pickVoice(P.voice.pref); if (vc) u.voice = vc;
        const nat = vc && /natural|neural|online/i.test(vc.name);
        u.pitch = nat ? 1 : P.voice.pitch; u.rate = P.voice.rate; u.volume = 1;   // vozes neurais soam melhor sem alterar o tom
        u.onstart = () => hooks.start && hooks.start();
        u.onend = u.onerror = () => hooks.end && hooks.end();
        root.speechSynthesis.speak(u);
      } catch (e) { hooks.end && hooks.end(); }
    },
    // ---- voz natural (Piper): frase a frase, tocando enquanto a próxima é gerada ----
    ctx() { if (!this.ac) { const AC = root.AudioContext || root.webkitAudioContext; if (AC) this.ac = new AC(); } if (this.ac && this.ac.state === 'suspended') this.ac.resume(); return this.ac; },
    chain(ac, src, fx) {
      let node = src;
      if (fx === 'deep' || fx === 'warm') {
        const ls = ac.createBiquadFilter(); ls.type = 'lowshelf'; ls.frequency.value = fx === 'deep' ? 240 : 180; ls.gain.value = fx === 'deep' ? 6 : 3;
        const hs = ac.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 5000; hs.gain.value = fx === 'deep' ? -4 : -2;
        node.connect(ls); ls.connect(hs); node = hs;
      } else if (fx === 'velvet') {
        // aveludada e próxima: um pouco mais de corpo, menos brilho e volume bem uniforme
        const f = (type, freq, gain, q) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.gain.value = gain; if (q) b.Q.value = q; node.connect(b); node = b; };
        f('lowshelf', 230, 2.5); f('peaking', 3300, -.8, .9); f('highshelf', 7000, -2);
        const c = ac.createDynamicsCompressor(); c.threshold.value = -26; c.ratio.value = 2.5; c.knee.value = 18; c.attack.value = .008; c.release.value = .18; node.connect(c); node = c;
      } else if (fx === 'robot') {
        // leve modulação em anel: soa como robô simpático, mas continua inteligível
        const dry = ac.createGain(); dry.gain.value = .75;
        const ring = ac.createGain(); ring.gain.value = 0;
        const osc = ac.createOscillator(); osc.frequency.value = 52; const depth = ac.createGain(); depth.gain.value = .35;
        osc.connect(depth); depth.connect(ring.gain); osc.start(); src.addEventListener('ended', () => { try { osc.stop(); } catch (e) { /* ok */ } });
        const mix = ac.createGain(); node.connect(dry); node.connect(ring); dry.connect(mix); ring.connect(mix); node = mix;
      }
      node.connect(ac.destination);
    },
    /** deixa o motor da voz pronto (carrega o modelo já baixado) para a primeira fala sair rápido */
    warm(P) { const k = P && P.voice.piper; if (!k) return; const id = PIPER[k].id; if (this.stored.has(id) && !this.warmed[id]) { this.warmed[id] = true; this.post({ type: 'load', voiceId: id }); } },
    warmed: {}, rtf: [],
    /** frases curtas: a primeira sai mais rápido; frases longas são quebradas nas vírgulas */
    split(text) {
      const out = [];
      (text.match(/[^.!?…:;]+[.!?…:;]*/g) || [text]).map(x => x.trim()).filter(Boolean).forEach(sn => {
        if (sn.length <= 110) { out.push(sn); return; }
        let cur = '';
        sn.split(/(?<=,)\s+/).forEach(w => { if ((cur + ' ' + w).length > 110 && cur) { out.push(cur.trim()); cur = w; } else cur = (cur + ' ' + w).trim(); });
        if (cur) out.push(cur);
      });
      return out;
    },
    slow() { const r = this.rtf.slice(-4); return r.length >= 3 && r.reduce((a, b) => a + b, 0) / r.length > 1.7; },
    async piperSpeak(text, P, hooks, tok) {
      const ac = this.ctx(); const id = PIPER[P.voice.piper].id;
      const parts = this.split(text), opt = { len: P.voice.len, ns: P.voice.ns, nw: P.voice.nw };
      let started = false, next = this.synth(id, parts[0], opt);
      for (let i = 0; i < parts.length; i++) {
        let d;
        if (!started) {
          // se a primeira frase demorar demais (aparelho lento / motor ainda carregando), fala com a voz do aparelho
          d = await Promise.race([next, new Promise(r => setTimeout(() => r({ type: 'timeout' }), 9000))]);
          if (d.type === 'timeout') { if (tok === this.tok) { this.tok++; this.browserSpeak(text, P, hooks); } return; }
        } else d = await next;
        if (tok !== this.tok) return;
        if (i + 1 < parts.length) next = this.synth(id, parts[i + 1], opt);      // gera a próxima frase enquanto toca esta
        if (!d || d.type !== 'audio') { if (!started) { this.browserSpeak(text, P, hooks); return; } break; }
        let buf; try { buf = ac.createBuffer(1, d.pcm.length, d.rate); buf.copyToChannel(d.pcm, 0); } catch (e) { break; }
        if (tok !== this.tok) return;
        if (buf.duration > .5 && d.ms) { this.rtf.push(d.ms / 1000 / buf.duration); if (this.rtf.length > 8) this.rtf.shift(); if (this.slow()) this.emit(); }
        await new Promise(res => {
          const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = P.voice.play || 1;
          this.chain(ac, src, P.voice.fx); this.src = src;
          src.onended = res; src.start();
          if (!started) { started = true; hooks.start && hooks.start(); }
        });
        if (tok !== this.tok) return;
        if (P.voice.gap && i + 1 < parts.length) { await new Promise(r => setTimeout(r, P.voice.gap)); if (tok !== this.tok) return; }   // respiro entre as frases
      }
      hooks.end && hooks.end();
    },
    speak(text, P, hooks) {
      hooks = hooks || {};
      this.stop();
      if (!this.on || !text) { hooks.end && hooks.end(); return; }
      const clean = (P.voice.calm ? noBark : x => x)(sanToSpeech(String(text))).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim();
      if (!clean) { hooks.end && hooks.end(); return; }
      const tok = this.tok;
      if (this.status(P) === 'ready' && !this.slow() && this.ctx()) this.piperSpeak(clean, P, hooks, tok).catch(() => this.browserSpeak(clean, P, hooks));
      else this.browserSpeak(clean, P, hooks);
    },
    stop() {
      this.tok++;
      try { root.speechSynthesis && root.speechSynthesis.cancel(); } catch (e) { /* ok */ }
      try { if (this.src) { this.src.onended = null; this.src.stop(); } } catch (e) { /* ok */ }
      this.src = null;
    }
  };
  if (typeof window !== 'undefined') Voice.init();

  const api = { PERSONAS, AV, OPENINGS, openingInfo, compose, myMove, phaseOf, Voice, PIPER, sanToSpeech, noBark, byId: id => PERSONAS.find(p => p.id === id) || PERSONAS[0], fill };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChessCoaches = api;
})(typeof window !== 'undefined' ? window : globalThis);
