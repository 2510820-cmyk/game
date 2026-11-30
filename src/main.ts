import { Game } from "./core/Game";
import "./ui/game.css";
import "./ui/driving.css";

const game = new Game();
void game.start().catch(error => game.reportError(error));
import.meta.hot?.dispose(() => game.dispose());
