// Blueprint 09 (dirección del hub de 2026-10-19): instalador del SO ficticio del PC del PJ. Punto de
// entrada para el integrador: lo muestra la primera vez que el jugador entra al PC; al terminar guarda
// `os.installed` (acción 'os/installed' con el usuario) y muestra el escritorio. El PC instala sin red:
// el wifi se conecta después, desde el escritorio (contrato de la ronda 5, §1).
export { OsInstaller, type OsInstallerProps } from './OsInstaller'
export { OS_NAME } from './copy'
export { checkUser, PC_NET, USER_DEFAULT } from './model'
