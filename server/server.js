const app = require('./src/app');
const { PORT } = require('./src/config');

app.listen(PORT, () => {
  console.log(`Vipra API prête sur http://localhost:${PORT}`);
  console.log(`Le front est aussi servi à cette adresse (client/ statique).`);
});
