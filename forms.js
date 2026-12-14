// Modelos de formulário. Cada campo: {k, t (tipo), l (rótulo), op (opções), ...}
// Tipos: ponto, texto, area, num, radio, multi, sn, coord, hora, data, croqui, midia, outro
const SN = ['Sim', 'Não'];
export const ATIVIDADES_ATA = ['Reunião inicial com os presentes e leitura do objeto da perícia', 'Apresentação da equipe e da metodologia dos trabalhos',
  'Percurso e reconhecimento das divisas', 'Instalação da base GNSS e medição dos vértices e divisas', 'Levantamento aerofotogramétrico com drone',
  'Fotos 360° e oblíquas com drone', 'Registro fotográfico terrestre', 'Coleta de informações dos presentes (por escrito e gravadas)',
  'Vistoria do uso do solo e das lavouras', 'Vistoria das benfeitorias e da rede elétrica', 'Verificação de cursos d’água e áreas úmidas', 'Tradagem e observação dos solos'];
export const QUALIDADES_ATA = ['Parte', 'Curador / representante da parte', 'Advogado(a)', 'Assistente técnico', 'Oficial de justiça', 'Preposto / representante de empresa', 'Informante do imóvel (morador, funcionário)', 'Confrontante', 'Outro'];

export const MODELOS = {
  barramento: {
    nome: 'Ficha do barramento',
    curto: 'Ficha',
    manual: true,
    descricao: 'Reservatório, maciço, extravasor, água, APP e entrevista (seções 1 a 9)',
    fotosSugeridas: ['Vista geral', 'Crista do maciço', 'Talude de montante', 'Talude de jusante', 'Extravasor', 'Lâmina d’água', 'APP / entorno', 'Erosão / dano', 'Medição'],
    secoes: [
      { t: '1. Identificação', pag: 1, campos: [
        { k: 'ponto', t: 'ponto', l: 'Ponto', obrig: true },
        { k: 'situacao_car', t: 'texto', l: 'Situação no CAR', dica: 'Preenchido pelo ponto, se houver' },
        { k: 'data', t: 'data', l: 'Data' },
        { k: 'hora_inicio', t: 'hora', l: 'Hora início' },
        { k: 'hora_fim', t: 'hora', l: 'Hora fim' },
        { k: 'coord_notificada', t: 'texto', l: 'Coord. notificada / de referência', soLeitura: true },
        { k: 'coord_medida', t: 'coord', l: 'Coord. medida no ponto' },
        { k: 'equipe', t: 'texto', l: 'Equipe' },
        { k: 'tempo', t: 'multi', l: 'Tempo', op: ['Sol', 'Nublado', 'Chuva', 'Vento forte'] },
      ] },
      { t: '2. O que existe no ponto', pag: 2, campos: [
        { k: 'feicao', t: 'multi', l: 'Feição', op: ['Reservatório com barramento (maciço)', 'Tanque escavado (sem maciço)', 'Curso d’água natural sem barramento', 'Lavoura / pastagem / área seca', 'Estrada / bueiro', 'Bacia de contenção / caixa seca'], outro: true },
      ] },
      { t: '3. Maciço', pag: 3, se: { k: 'feicao', tem: 'Reservatório com barramento (maciço)' }, campos: [
        { k: 'macico_altura', t: 'num', l: 'Altura aprox. (m)', passo: 0.1 },
        { k: 'macico_altura_gnss', t: 'multi', l: 'Altura', op: ['Medida com GNSS'] },
        { k: 'macico_comprimento', t: 'num', l: 'Comprimento da crista (m)', passo: 0.5 },
        { k: 'macico_largura', t: 'num', l: 'Largura da crista (m)', passo: 0.1 },
        { k: 'macico_material', t: 'radio', l: 'Material', op: ['Terra'], outro: true },
        { k: 'extravasor', t: 'multi', l: 'Extravasor', op: ['Não há', 'Canal / sangradouro', 'Tubulação', 'Monge'] },
        { k: 'macico_estado', t: 'multi', l: 'Estado', op: ['Bom', 'Erosão', 'Trincas', 'Infiltração / surgência', 'Árvores no talude'] },
      ] },
      { t: '4. Água', pag: 6, campos: [
        { k: 'lamina', t: 'sn', l: 'Lâmina d’água' },
        { k: 'lamina_area', t: 'num', l: 'Área da lâmina (m²)', passo: 1 },
        { k: 'lamina_prof', t: 'num', l: 'Profundidade máx. (m)', passo: 0.1 },
        { k: 'curso', t: 'radio', l: 'Curso d’água', op: ['Perene', 'Intermitente', 'Não há'] },
        { k: 'uso_agua', t: 'multi', l: 'Uso da água', op: ['Animais', 'Irrigação', 'Peixes', 'Nenhum'] },
      ] },
      { t: '5. Ambiental (APP e entorno)', pag: 7, campos: [
        { k: 'app_vegetacao', t: 'radio', l: 'Vegetação na APP', op: ['Preservada', 'Parcial', 'Ausente'] },
        { k: 'erosao', t: 'sn', l: 'Erosão / assoreamento' },
        { k: 'supressao', t: 'sn', l: 'Supressão recente' },
        { k: 'fogo', t: 'sn', l: 'Fogo' },
        { k: 'gado_app', t: 'sn', l: 'Gado na APP' },
        { k: 'lixo', t: 'sn', l: 'Lixo / óleo' },
        { k: 'dano', t: 'sn', l: 'Indício de dano ambiental', destaque: true },
        { k: 'dano_desc', t: 'area', l: 'Descrever o dano', se: { k: 'dano', igual: 'Sim' } },
      ] },
      { t: '6. Informações do responsável da fazenda', pag: 7, campos: [
        { k: 'resp_nome', t: 'texto', l: 'Nome / função' },
        { k: 'construida', t: 'radio', l: 'Construída em', op: ['Antes de 22/07/2008', 'Depois', 'Não sabe'] },
        { k: 'rompimento', t: 'sn', l: 'Rompimento / transbordo' },
        { k: 'outorga', t: 'radio', l: 'Outorga / cadastro', op: ['Sim', 'Não', 'Não sabe'] },
      ] },
      { t: '7. Registros feitos', pag: 8, campos: [
        { k: 'drone', t: 'multi', l: 'Drone', op: ['360° a 100 m', '360° a 40 m', 'Oblíquas 4 lados', 'Órbita do maciço', 'Vídeo', 'Mapeamento do bloco'] },
        { k: 'fotos_camera', t: 'texto', l: 'Fotos em outra câmera (nº)', dica: 'As fotos do app entram sozinhas' },
        { k: 'pontos_gnss', t: 'num', l: 'Pontos GNSS (qtde)', passo: 1 },
      ] },
      { t: '8. Croqui', pag: 9, campos: [
        { k: 'croqui', t: 'croqui', l: 'Croqui (norte, ponto, feições, fluxo da água, posição das fotos)' },
      ] },
      { t: '9. Observações', pag: 9, campos: [
        { k: 'obs', t: 'area', l: 'Observações' },
        { k: 'responsavel', t: 'texto', l: 'Responsável pela ficha', obrig: true },
      ] },
    ],
  },

  vistoria: {
    nome: 'Ponto de vistoria',
    curto: 'Vistoria',
    descricao: 'Ponto genérico: coordenada, uso do solo, situação e fotos',
    fotosSugeridas: ['Vista geral', 'Detalhe', 'Uso do solo', 'Limite / divisa', 'Vegetação', 'Dano ambiental', 'Benfeitoria'],
    secoes: [
      { t: 'Identificação', campos: [
        { k: 'ponto', t: 'ponto', l: 'Ponto', obrig: true },
        { k: 'data', t: 'data', l: 'Data' },
        { k: 'hora_inicio', t: 'hora', l: 'Hora' },
        { k: 'coord_notificada', t: 'texto', l: 'Coord. de referência', soLeitura: true },
        { k: 'coord_medida', t: 'coord', l: 'Coord. medida' },
        { k: 'finalidade', t: 'texto', l: 'Finalidade do ponto', dica: 'Ex.: conferir AUAS, divisa, APP' },
      ] },
      { t: 'Situação', campos: [
        { k: 'uso_solo', t: 'multi', l: 'Uso do solo', op: ['Lavoura', 'Pastagem', 'Vegetação nativa', 'Regeneração', 'APP', 'Reserva Legal', 'Corpo d’água', 'Benfeitoria', 'Estrada', 'Solo exposto'], outro: true },
        { k: 'situacao', t: 'area', l: 'Situação observada' },
        { k: 'dano', t: 'sn', l: 'Indício de dano ambiental', destaque: true },
        { k: 'dano_desc', t: 'area', l: 'Descrever o dano', se: { k: 'dano', igual: 'Sim' } },
        { k: 'croqui', t: 'croqui', l: 'Croqui (opcional)' },
        { k: 'obs', t: 'area', l: 'Observações' },
        { k: 'responsavel', t: 'texto', l: 'Responsável', obrig: true },
      ] },
    ],
  },

  ata_vistoria: {
    nome: 'Ata de vistoria',
    curto: 'Ata',
    ata: true,
    descricao: 'Abertura, equipe e presentes, atividades, encerramento, fotos do grupo e assinaturas no iPad',
    fotosSugeridas: ['Grupo – início', 'Grupo – término', 'Reunião inicial', 'Atividade em campo', 'Documento apresentado'],
    secoes: [
      { t: '1. Abertura', campos: [
        { k: 'ponto', t: 'ponto', l: 'Código do local (nome das fotos)', obrig: true, dica: 'Ex.: ATA, FORUM, SEDE' },
        { k: 'data', t: 'data', l: 'Data', obrig: true },
        { k: 'hora_inicio', t: 'hora', l: 'Hora de início', obrig: true },
        { k: 'local_encontro', t: 'texto', l: 'Local de encontro', dica: 'Ex.: em frente ao Fórum da Comarca de Nova Mutum/MT' },
        { k: 'local_vistoria', t: 'area', l: 'Local da vistoria (imóvel e acesso)', max: 400 },
        { k: 'coord_medida', t: 'coord', l: 'Coordenada do início da vistoria no imóvel' },
      ] },
      { t: '2. Equipe técnica', campos: [
        { k: 'equipe', t: 'equipe', l: 'Marque quem participou e complete função e registro' },
      ] },
      { t: '3. Demais presentes', campos: [
        { k: 'pessoas', t: 'pessoas', l: 'Partes, advogados, assistentes técnicos, oficial de justiça, informantes do imóvel etc.' },
        { k: 'ausentes', t: 'area', l: 'Intimados que não compareceram', max: 400 },
      ] },
      { t: '4. Atividades realizadas', campos: [
        { k: 'atividades', t: 'multi', l: 'Marque o que foi feito (vira o texto da ata)', op: ATIVIDADES_ATA },
        { k: 'complemento', t: 'area', l: 'Complemento – resumo do que foi feito', max: 1500, grande: true,
          dica: 'Descreva o que foi feito e por onde se andou, em ordem; não registre conclusões. Detalhes ficam nas fichas de ponto e nas gravações' },
        { k: 'ocorrencias', t: 'area', l: 'Ocorrências (impedimentos, divergências registradas, chuva, acesso)', max: 800 },
        { k: 'documentos', t: 'area', l: 'Documentos apresentados ou recebidos no local', max: 500 },
      ] },
      { t: '5. Encerramento', campos: [
        { k: 'hora_fim', t: 'hora', l: 'Hora de término', obrig: true },
        { k: 'continuacao', t: 'texto', l: 'Continuação dos trabalhos (se houver)', dica: 'Ex.: retorno em 18/12/2026 às 8h para o voo do drone' },
        { k: 'responsavel', t: 'texto', l: 'Responsável pela redação da ata', obrig: true },
      ] },
      { t: '6. Assinaturas', campos: [
        { k: 'assinaturas', t: 'assinaturas', l: 'Assinatura de cada presente no iPad (com o dedo ou a caneta)' },
      ] },
    ],
  },

  pericia_ponto: {
    nome: 'Ponto de perícia (vértice / divisa)',
    curto: 'Ponto perícia',
    pericia: true,
    descricao: 'Vértice do croqui, divisa, marco ou feição: coordenada, quem indicou, concordância das partes, gravação',
    fotosSugeridas: ['Vista geral', 'Marco / vértice', 'Cerca / divisa', 'Indicação da parte', 'Benfeitoria', 'Uso do solo', 'Curso d’água / APP', 'Detalhe'],
    secoes: [
      { t: '1. Identificação', campos: [
        { k: 'ponto', t: 'ponto', l: 'Ponto (V1…V9, S1, F1 ou novo)', obrig: true },
        { k: 'data', t: 'data', l: 'Data' },
        { k: 'hora_inicio', t: 'hora', l: 'Hora' },
        { k: 'coord_notificada', t: 'texto', l: 'Coord. de referência (croqui / imagem)', soLeitura: true },
        { k: 'coord_medida', t: 'coord', l: 'Coord. medida no ponto' },
        { k: 'gnss_id', t: 'texto', l: 'Nome do ponto no GNSS (HiPer Lite)', dica: 'Ex.: V1_RTK' },
        { k: 'equipe', t: 'texto', l: 'Equipe' },
      ] },
      { t: '2. O que existe no ponto', campos: [
        { k: 'feicao', t: 'multi', l: 'Feição', op: ['Vértice do croqui', 'Marco', 'Cerca / divisa', 'Estrada / carreador', 'Curso d’água', 'Borda de mata', 'Lavoura', 'Sede / benfeitoria', 'Sem materialização'], outro: true },
        { k: 'materializacao', t: 'radio', l: 'Materialização', op: ['Marco de concreto', 'Piquete / estaca', 'Mourão / cerca', 'Árvore / referência natural', 'Nenhuma'], outro: true },
        { k: 'cerca_estado', t: 'radio', l: 'Cerca (se houver)', op: ['Nova', 'Antiga / conservada', 'Antiga / precária', 'Removida / vestígios', 'Não há'] },
        { k: 'descricao', t: 'area', l: 'Descrição do local e da divisa' },
        { k: 'confrontante', t: 'texto', l: 'Confrontante neste trecho' },
      ] },
      { t: '3. Indicação das partes', campos: [
        { k: 'indicado_por', t: 'texto', l: 'Quem indicou o ponto (nome e qualidade)' },
        { k: 'concordancia', t: 'radio', l: 'Posição das partes', op: ['Todos concordam', 'Há divergência', 'Só uma parte presente', 'Nenhuma parte presente'] },
        { k: 'divergencia', t: 'area', l: 'Qual a divergência (o que cada parte indica)', se: { k: 'concordancia', igual: 'Há divergência' } },
        { k: 'gravacoes', t: 'midia', l: 'Gravações (áudio / vídeo) da indicação no terreno' },
      ] },
      { t: '4. Croqui e observações', campos: [
        { k: 'croqui', t: 'croqui', l: 'Croqui (norte, ponto, divisa, fotos)' },
        { k: 'obs', t: 'area', l: 'Observações' },
        { k: 'responsavel', t: 'texto', l: 'Responsável pela ficha', obrig: true },
      ] },
    ],
  },

  pericia_uso: {
    nome: 'Uso, posse e benfeitorias',
    curto: 'Uso e posse',
    pericia: true,
    descricao: 'Uso atual, quem explora, desde quando, benfeitorias e alterações recentes',
    fotosSugeridas: ['Vista geral', 'Lavoura', 'Pastagem', 'Reserva / mata', 'Casa / sede', 'Galpão / barracão', 'Silo / secador', 'Curral', 'Poço / caixa d’água', 'Energia', 'Detalhe'],
    secoes: [
      { t: '1. Local', campos: [
        { k: 'ponto', t: 'ponto', l: 'Ponto / local', obrig: true },
        { k: 'data', t: 'data', l: 'Data' },
        { k: 'hora_inicio', t: 'hora', l: 'Hora' },
        { k: 'coord_medida', t: 'coord', l: 'Coordenada' },
      ] },
      { t: '2. Uso do solo', campos: [
        { k: 'uso', t: 'multi', l: 'Uso atual', op: ['Lavoura', 'Pastagem', 'Vegetação nativa', 'Regeneração', 'Reserva Legal', 'APP', 'Sede / benfeitorias', 'Estrada', 'Solo exposto'], outro: true },
        { k: 'cultura', t: 'texto', l: 'Cultura / safra atual', dica: 'Ex.: soja 2026/27' },
        { k: 'quem_explora', t: 'texto', l: 'Quem explora a área (informado)' },
        { k: 'desde_quando', t: 'texto', l: 'Desde quando (informado)' },
        { k: 'agricultavel', t: 'area', l: 'Área agricultável observada (limites, trechos)' },
      ] },
      { t: '3. Benfeitorias', campos: [
        { k: 'benfeitorias', t: 'multi', l: 'Benfeitorias', op: ['Casa', 'Galpão / barracão', 'Silo / secador', 'Curral', 'Cerca', 'Poço / caixa d’água', 'Rede de energia', 'Estrada interna', 'Represa / tanque'], outro: true },
        { k: 'benf_desc', t: 'area', l: 'Descrição, estado e idade aparente' },
        { k: 'energia', t: 'radio', l: 'Energia elétrica', op: ['Rede (concessionária)', 'Gerador / solar', 'Não há'] },
      ] },
      { t: '4. Alterações e áreas protegidas', campos: [
        { k: 'alteracao', t: 'sn', l: 'Sinais de abertura / alteração recente', destaque: true },
        { k: 'alteracao_desc', t: 'area', l: 'O que mudou e quando (informado / observado)', se: { k: 'alteracao', igual: 'Sim' } },
        { k: 'reserva_obs', t: 'area', l: 'Reserva / APP observadas no local' },
        { k: 'gravacoes', t: 'midia', l: 'Gravações (áudio / vídeo)' },
        { k: 'obs', t: 'area', l: 'Observações' },
        { k: 'responsavel', t: 'texto', l: 'Responsável pela ficha', obrig: true },
      ] },
    ],
  },

  pericia_info: {
    nome: 'Presentes e informações prestadas',
    curto: 'Informações',
    pericia: true,
    descricao: 'Quem acompanhou a vistoria e o que informou, por escrito, áudio ou vídeo',
    fotosSugeridas: ['Reunião inicial', 'Presentes', 'Documento apresentado', 'Indicação no mapa'],
    secoes: [
      { t: '1. Vistoria', campos: [
        { k: 'ponto', t: 'ponto', l: 'Local da reunião / informação', obrig: true, dica: 'Ex.: FORUM, SEDE, V1' },
        { k: 'data', t: 'data', l: 'Data' },
        { k: 'hora_inicio', t: 'hora', l: 'Hora início' },
        { k: 'hora_fim', t: 'hora', l: 'Hora fim' },
        { k: 'coord_medida', t: 'coord', l: 'Coordenada do local' },
      ] },
      { t: '2. Presentes', campos: [
        { k: 'presentes', t: 'area', l: 'Presentes (um por linha: nome – qualidade – documento/OAB – telefone)' },
        { k: 'ausencias', t: 'area', l: 'Partes / advogados intimados e ausentes' },
      ] },
      { t: '3. Informações prestadas', campos: [
        { k: 'consentimento', t: 'sn', l: 'Informantes autorizaram a gravação (dito na própria gravação)' },
        { k: 'gravacoes', t: 'midia', l: 'Gravações (um arquivo por informante)' },
        { k: 'informacoes', t: 'area', l: 'Resumo escrito das informações (quem disse o quê)', grande: true },
        { k: 'documentos', t: 'area', l: 'Documentos apresentados no local' },
      ] },
      { t: '4. Encerramento', campos: [
        { k: 'obs', t: 'area', l: 'Observações' },
        { k: 'responsavel', t: 'texto', l: 'Responsável pela ficha', obrig: true },
      ] },
    ],
  },

  fotos: {
    nome: 'Registro de fotos',
    curto: 'Fotos',
    descricao: 'Só fotos com carimbo e observação, sem ficha',
    fotosSugeridas: ['Vista geral', 'Detalhe', 'Acesso', 'Benfeitoria', 'Divisa'],
    secoes: [
      { t: 'Local', campos: [
        { k: 'ponto', t: 'ponto', l: 'Ponto / local', obrig: true },
        { k: 'data', t: 'data', l: 'Data' },
        { k: 'obs', t: 'area', l: 'Observação geral' },
      ] },
    ],
  },
};

// Modelos mostrados quando o trabalho não define a lista (trabalhos antigos)
export const MODELOS_PADRAO = ['barramento', 'vistoria', 'fotos'];
export function modelosDoTrabalho(t) {
  const l = (t?.modelos || []).filter(k => MODELOS[k]);
  return l.length ? l : MODELOS_PADRAO;
}
export const QUALIDADES = ['Parte embargante', 'Parte embargada', 'Representante / preposto', 'Advogado(a)', 'Assistente técnico', 'Confrontante', 'Morador / funcionário', 'Outro'];

export function todosCampos(modelo) {
  return MODELOS[modelo].secoes.flatMap(s => s.campos.map(c => ({ ...c, secao: s.t, secaoSe: s.se })));
}

// Manual de preenchimento (imagens das páginas, guardadas no app para uso sem internet)
export const MANUAL = {
  paginas: 10,
  indice: [['Regras gerais', 1], ['1 Identificação', 1], ['2 O que existe', 2], ['3 Maciço', 3], ['4 Água', 6], ['5 Ambiental', 7], ['6 Responsável', 7], ['7 Registros', 8], ['8 Croqui', 9], ['9 Observações', 9], ['Conferência final', 10]],
};
