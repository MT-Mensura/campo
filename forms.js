// Modelos de formulário. Cada campo: {k, t (tipo), l (rótulo), op (opções), ...}
// Tipos: ponto, texto, area, num, radio, multi, sn, coord, hora, data, croqui, outro
const SN = ['Sim', 'Não'];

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

export function todosCampos(modelo) {
  return MODELOS[modelo].secoes.flatMap(s => s.campos.map(c => ({ ...c, secao: s.t, secaoSe: s.se })));
}

// Manual de preenchimento (imagens das páginas, guardadas no app para uso sem internet)
export const MANUAL = {
  paginas: 10,
  indice: [['Regras gerais', 1], ['1 Identificação', 1], ['2 O que existe', 2], ['3 Maciço', 3], ['4 Água', 6], ['5 Ambiental', 7], ['6 Responsável', 7], ['7 Registros', 8], ['8 Croqui', 9], ['9 Observações', 9], ['Conferência final', 10]],
};
