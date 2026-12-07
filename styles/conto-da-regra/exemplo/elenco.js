/* Elenco do exemplo "A cidade das lanternas". Separado do motor: troque por outro elenco sem mexer no kit.
 * altura em metros · cabelo.tipo: franja | coque | gorro | curto | careca | bebe | rabo
 * gorro: cor = cor do gorro, lados = cor do cabelo que aparece, faixa = barra do gorro */
CR.elenco = {
  lia:   { nome: 'Lia', altura: 1.3, semente: 3, cabelo: { tipo: 'franja', cor: '#1d1a24' }, roupa: { cor: '#f4c430', gola: '#e0a31c', fecho: true, padrao: 'trico', cor2: 'rgba(150,90,0,0.35)' } },
  tito:  { nome: 'Tito', altura: 1.0, semente: 5, cabelo: { tipo: 'gorro', cor: '#2f6bd1', lados: '#d9622b', faixa: '#1f4f9a' }, roupa: { cor: '#4f9a62', padrao: 'listras', cor2: '#2f6a44' } },
  dita:  { nome: 'Dita', altura: 1.45, semente: 7, cabelo: { tipo: 'coque', cor: '#ececf2' }, roupa: { cor: '#7b3fa0', gola: '#e8d9a8', padrao: 'losangos', cor2: '#5e2a80' } },
  mae:   { nome: 'Mãe', altura: 1.62, semente: 9, cabelo: { tipo: 'rabo', cor: '#5a3420' }, roupa: { cor: '#b8433a', gola: '#efe6d2' } },
  bebe:  { nome: 'Tito bebê', tipo: 'bebe', altura: 0.7, semente: 11, cabelo: { tipo: 'bebe', cor: '#d9622b' }, roupa: { cor: '#bcd4f0' } },
  velho: { nome: 'Seu Otávio', altura: 1.62, semente: 13, cabelo: { tipo: 'careca', cor: '#f1efe9', lados: '#d8d6d0' }, roupa: { cor: '#4f6488', botoes: true, padrao: 'xadrez', cor2: '#2b3a58' } },
  rosto1: { nome: 'vizinha', altura: 1.6, semente: 15, cabelo: { tipo: 'cacheado', cor: '#c8692b' }, roupa: { cor: '#3c8a63', gola: '#efe6d2', padrao: 'trico', cor2: 'rgba(0,40,20,0.35)' } },
  rosto2: { nome: 'vizinho', altura: 1.7, semente: 17, cabelo: { tipo: 'espetado', cor: '#2b1d16' }, roupa: { cor: '#a34d6b', padrao: 'xadrez', cor2: '#5a1e34' } },
  rosto3: { nome: 'vizinha 2', altura: 1.55, semente: 19, cabelo: { tipo: 'coque', cor: '#e2c36a' }, roupa: { cor: '#3f6fb5', botoes: true } },
  padeiro: { nome: 'padeiro', altura: 1.85, semente: 21, cabelo: { tipo: 'espetado', cor: '#6b3b1f' }, roupa: { cor: '#f1ece0', gola: '#d9cfb8', padrao: 'avental', cor2: '#c9a27a' } },
  filho1: { nome: 'filho do padeiro', altura: 1.1, semente: 23, cabelo: { tipo: 'curto', cor: '#6b3b1f' }, roupa: { cor: '#c97b2c' } },
  filho2: { nome: 'filha do padeiro', altura: 0.95, semente: 25, cabelo: { tipo: 'rabo', cor: '#6b3b1f' }, roupa: { cor: '#d95f76' } },
  celina: { nome: 'dona Celina', altura: 1.5, semente: 27, cabelo: { tipo: 'coque', cor: '#9aa0a8' }, roupa: { cor: '#2f7f8f', gola: '#efe6d2' } },
  menino: { nome: 'menino', altura: 1.05, semente: 29, cabelo: { tipo: 'cacheado', cor: '#151515' }, roupa: { cor: '#8a5bb0', padrao: 'listras', cor2: '#e8d9a8' } },
  professora: { nome: 'professora', altura: 1.68, semente: 31, cabelo: { tipo: 'rabo', cor: '#2b1d16' }, roupa: { cor: '#5d6470', gola: '#efe6d2', botoes: true } },
  aluno1: { nome: 'aluno', altura: 1.25, semente: 33, cabelo: { tipo: 'espetado', cor: '#e2c36a' }, roupa: { cor: '#3f6fb5', padrao: 'listras', cor2: '#1d1d1d' } },
  aluno2: { nome: 'aluna', altura: 1.2, semente: 35, cabelo: { tipo: 'franja', cor: '#c86a2b' }, roupa: { cor: '#3c8a63' } },
  aluno3: { nome: 'aluno 2', altura: 1.3, semente: 37, cabelo: { tipo: 'gorro', cor: '#b8433a', lados: '#2b1d16', faixa: '#7a2a24' }, roupa: { cor: '#d08a2e' } },
  figurantes: {
    cabelos: ['#2b1d16', '#6b3b1f', '#c86a2b', '#e2c36a', '#d9d9d9', '#151515', '#8a5a3a'],
    tipos: ['curto', 'franja', 'coque', 'rabo', 'careca', 'gorro', 'espetado', 'cacheado'],
    roupas: ['#3f6fb5', '#b8433a', '#3c8a63', '#8a5bb0', '#d08a2e', '#5d6470', '#a34d6b', '#2f8f9a'],
  },
};
