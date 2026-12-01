// Dados de exemplo extraídos de Pesagens_Tauá.xlsx (fechamentos 12/10 a 07/12/2026).
// Telefones são fictícios. Senha de demonstração: 1234.
window.DADOS = {
  fazendas: [
    { id: 'amanda', nome: 'AMANDA', polo: 'Moju', arrendatarios: ['ANTONIO CARLOS (CASTRO)', 'VALMIR', 'ROSEMILSON CARVALHO (CAMBITO)', 'GIOVANI CEZAR ARAGÃO', 'GOIANO', 'MARIPALMA', 'NEURIVAN DE SOUZA SILVA', 'JOSUE MORAES (BUDA)'] },
    { id: 'malhada', nome: 'Malhada da Areia', polo: 'Moju', arrendatarios: ['VICPALMA'] },
    { id: 'prateada', nome: 'PRATEADA', polo: 'Moju', arrendatarios: ['MARCO ANTONIO SOUZA MACHADO'] },
    { id: 'kakuri', nome: 'KAKURI', polo: 'Moju', arrendatarios: ['MARCO ANTONIO SOUZA MACHADO'] },
    { id: 'andorinha', nome: 'ANDORINHA', polo: 'Moju', arrendatarios: ['EDMILSON MIRANDA PINHEIRO'] },
    { id: 'ademar', nome: 'ADEMAR', polo: 'Moju', arrendatarios: ['AGROSURI'] },
    { id: 'nippak', nome: 'Nippak', polo: 'Tomé Açu', arrendatarios: ['Coop. T.A.'] },
    { id: 'rancho', nome: 'Rancho Barbosa', polo: 'Tomé Açu', arrendatarios: ['Mardônio Oliveira Maciel'] },
    { id: 'sonhomeu', nome: 'Sonho Meu', polo: 'Tomé Açu', arrendatarios: ['Jonison Monteiro Brito'] },
    { id: 'coelho', nome: 'Coelho', polo: 'Tomé Açu', arrendatarios: ['Cooperativa TBD'] },
    { id: 'angelim2', nome: 'Angelim 2', polo: 'Concórdia', arrendatarios: ['Ronaldo Godez'] },
    { id: 'santaclara', nome: 'Santa Clara', polo: 'Concórdia', arrendatarios: ['Coopemariju'] },
    { id: 'muniz', nome: 'MUNIZ/BUCAIA', polo: 'Concórdia', arrendatarios: ['Marcos Nunes'] },
    { id: 'total', nome: 'TOTAL', polo: 'Moju', arrendatarios: ['TOTAL'] }
  ].map(f => Object.assign({ senha: '1234', whatsapp: '5591900000000' }, f)),
  usuariosEscritorio: ['Gustavo', 'Ana', 'Carlos'],
  transportadores: ['CIF Arrendatário', 'HC Soluções', 'LR - VICPALMA']
};
