// Copia este archivo como mysql.config.js en la carpeta lib de BoxMine.
// Coloca la contraseña real únicamente en mysql.config.js.
// Ese archivo está excluido de Git mediante .gitignore.
export default {
  host: 'database-quad-shrub.sage.cloud.layerbase.dev',
  port: 46775,
  user: 'root',
  password: 'CAMBIA_ESTA_CONTRASENA',
  database: 'database',
  ssl: { rejectUnauthorized: true }
}
