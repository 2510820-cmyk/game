import { Game } from "./core/Game";
import "./ui/game.css";
import "./ui/driving.css";
import "./ui/instruments.css";

const game = new Game();
void game.start().catch(error => game.reportError(error));
import.meta.hot?.dispose(() => game.dispose());
