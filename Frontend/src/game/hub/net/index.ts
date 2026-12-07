// Dirección del hub de 2026-10-19: el wifi del PC. Punto de entrada para el integrador: la app Wifi del
// escritorio (lee y despacha al estado del hub) y lo que necesita la sala para la nota del tablero (el
// nombre de la red; la clave se lee de `snapshot.wifi.password`, que existe después de load()).
export { WifiApp, type WifiAppProps } from './WifiApp'
export { wifiCopy } from './copy'
export { NETWORKS, PC_IP, WIFI_SSID } from './wifi'
