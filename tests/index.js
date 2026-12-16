// O Node 22 não aceita pasta em `node --test site/tests/`: ele carrega a pasta como
// módulo, que cai neste index.js. Assim o comando do plano roda os mesmos testes.
require("./core.test.js");
