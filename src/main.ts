import { Game } from "./core/Game";
import "./ui/game.css";

const game = new Game();
void game.start().catch(error => game.reportError(error));
import.meta.hot?.dispose(() => game.dispose());
