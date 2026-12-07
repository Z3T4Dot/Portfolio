// Contrato de la ronda 5 §4.1–4.3: el marco de consola (shell) compartido por las dos máquinas de Cyber
// Ops. Punto de entrada para quien monta una consola: la consola local de srv-01 en el rack
// (server/ServerConsole) y la terminal del PC (terminal/Terminal), que montan la misma vista (ShellView).
//
// NOTA DE DISEÑO (la consola)
// - Capas puras: parse.ts (comillas, tuberías, sudo) → text.ts (cat/grep/head/tail/wc/sort/uniq/cut/awk)
//   y vfs.ts (archivos de cada máquina; los "vivos" salen de la simulación) → engine.ts (runShell).
// - runShell(ctx, línea) es puro: devuelve las líneas a imprimir y EFECTOS que la vista aplica: despachar
//   acciones de la simulación (comandos reales), lanzar un trabajo en primer plano (ping/ab/curl/scp/
//   reboot/deploy/restore/ticket; su tiempo lo mueve el reloj del hub), abrir nano, seguir el journal
//   (-f), conectar el wifi, abrir una app, entrar por ssh (apila una sesión) o salir.
// - Nada se ejecuta: el cuerpo que el jugador escribe se LEE (pattern matching), nunca se evalúa. La
//   salida del sistema queda en inglés (G11); las pistas y la ayuda se traducen (L10n).
// - Una sola fuente: la misma simulación que ven el Monitor, los Logs y el mapa de red.
// - La vista (ShellView.tsx) apila sesiones: `ssh` desde el PC abre srv-01 en la misma ventana; deriva del
//   reloj del hub lo que cambia solo (trabajos, journalctl -f, la caída de ssh) y lo fija al escribir.
export {
  runShell,
  curlLines,
  APP_NAMES,
  PC_COMMANDS,
  SRV_COMMANDS,
  type ShellContext,
  type ShellResult,
  type ShellEffect,
  type FollowSource,
  type Line,
  type Tone,
  type AppId,
} from './engine'
export { ShellView, LineView, type ShellViewProps } from './ShellView'
export { distance, nearest } from './suggest'
export { parseLine, tokenize } from './parse'
export { applyTextTool, fileOperands, isTextTool, TEXT_TOOLS } from './text'
export { readFile, listDir, resolvePath, completePath, isAuthEntry, type VfsContext, type Machine } from './vfs'
export { SRV_HELP, PC_HELP, MAN } from './man'
