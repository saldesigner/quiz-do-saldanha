const BICHOS = ['Capivara', 'Tucano', 'Onça', 'Tamanduá', 'Jabuti', 'Arara', 'Quati', 'Boto', 'Sagui', 'Preguiça', 'Tatu', 'Coruja', 'Jacaré', 'Siri', 'Bem-te-vi', 'Lontra'];
const JEITOS = ['Veloz', 'Feliz', 'Genial', 'Valente', 'Gigante', 'Radiante', 'Elegante', 'Zen', 'Audaz', 'Célebre'];
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

export function sortearApelido(emUso) {
  for (let i = 0; i < 60; i++) {
    const nome = `${sortear(BICHOS)} ${sortear(JEITOS)}`;
    if (!emUso.includes(nome)) return nome;
  }
  return `Capivara ${Math.floor(Math.random() * 900 + 100)}`;
}
