// Cadastro das fazendas, arrendatários e transportadoras.
// Atualizado em 01/12/2026 pela planilha docs/"Cadastro das fazendas - para atualizar.xlsx".
// whatsapp: só números (55 + DDD + número); vazio = o WhatsApp pede para escolher o contato na hora do envio.
// contato: pessoa da fazenda que recebe os documentos. As senhas ficam no servidor, não aqui.
window.DADOS = {
  fazendas: [
    { id: 'amanda', nome: 'AMANDA', polo: 'Moju', whatsapp: '', contato: 'Jaime', arrendatarios: ['ANTONIO CARLOS (CASTRO)', 'VALMIR', 'ROSEMILSON CARVALHO (CAMBITO)', 'GIOVANI CEZAR ARAGÃO', 'GOIANO', 'MARIPALMA', 'NEURIVAN DE SOUZA SILVA', 'JOSUE MORAES (BUDA)'] },
    { id: 'malhada', nome: 'MALHADA DA AREIA', polo: 'Moju', whatsapp: '5591991819986', contato: 'Jaqueline', arrendatarios: ['VICPALMA'] },
    { id: 'prateada', nome: 'PRATEADA', polo: 'Moju', whatsapp: '5591986100368', contato: 'Assunção', arrendatarios: ['MARCO ANTONIO SOUZA MACHADO'] },
    { id: 'kakuri', nome: 'KAKURI', polo: 'Moju', whatsapp: '5591986100368', contato: 'Assunção', arrendatarios: ['MARCO ANTONIO SOUZA MACHADO'] },
    { id: 'andorinha', nome: 'ANDORINHA', polo: 'Moju', whatsapp: '5591986100368', contato: 'Assunção', arrendatarios: ['EDMILSON MIRANDA PINHEIRO'] },
    { id: 'ademar', nome: 'ADEMAR', polo: 'Moju', whatsapp: '5591991165253', contato: 'Pamela', arrendatarios: ['AGROSURI'] },
    { id: 'nippak', nome: 'NIPPAK', polo: 'Tomé Açu', whatsapp: '5591992355974', contato: 'Ranniere', arrendatarios: ['Coop. T.A.'] },
    { id: 'rancho', nome: 'RANCHO BARBOSA', polo: 'Tomé Açu', whatsapp: '5591992642689', contato: 'Mardônio', arrendatarios: ['Mardônio Oliveira Maciel'] },
    { id: 'sonhomeu', nome: 'SONHO MEU', polo: 'Tomé Açu', whatsapp: '5591991039797', contato: 'Jonison', arrendatarios: ['Jonison Monteiro Brito'] },
    { id: 'coelho', nome: 'COELHO', polo: 'Tomé Açu', whatsapp: '5591991010603', contato: 'Fernando', arrendatarios: ['Cooperativa TBD'] },
    { id: 'angelim2', nome: 'ANGELIM 2', polo: 'Concórdia', whatsapp: '5591991807127', contato: 'Ronaldo Godez', arrendatarios: ['Ronaldo Godez'] },
    { id: 'santaclara', nome: 'SANTA CLARA', polo: 'Concórdia', whatsapp: '5591993304226', contato: 'Maicon', arrendatarios: ['Coopemariju'] },
    { id: 'muniz', nome: 'MUNIZ/BUCAIA', polo: 'Concórdia', whatsapp: '5591986248460', contato: 'Marcus Nunes', arrendatarios: ['Marcos Nunes', 'Marcelo Mendes', 'Enesiano'] },
    { id: 'total', nome: 'TOTAL', polo: 'Moju', whatsapp: '', contato: '', arrendatarios: ['TOTAL'] },
    { id: 'japonespontilhao', nome: 'JAPONES PONTILHAO', polo: 'Moju', whatsapp: '', contato: '', arrendatarios: ['MARCO ANTONIO SOUZA MACHADO'] } // incluída em 02/12/2026
  ],
  transportadores: ['CIF Arrendatário', 'HC Soluções', 'LR - VICPALMA']
};
// Lista sempre em ordem alfabética no app (sem diferenciar maiúsculas e acentos), não importa a ordem acima.
DADOS.fazendas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
