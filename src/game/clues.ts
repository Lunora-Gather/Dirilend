import { ridingTray, trayAt } from "../engine/engine";
import { DIR_VECTORS, type Action, type GameState, type LevelData } from "../engine/types";

/** Opening clues describe the puzzle, never a sequence of inputs. Once
 * the player deviates, choose an intention from the live solution instead. */
export const OPENINGS: Record<string, string> = {
  l05: "人在托盘上，等待也能前进",
  l02: "两台托盘在转角交接",
  l06: "两段横渡可以共用同一枚键",
  l07: "静止的托盘也能当桥",
  l27: "让横盘停在升降台旁",
  l09: "离开竖井前先想好回收位置",
  l08: "站在旁边也能借键给下一台",
  l28: "横盘前的托盘需要先让路",
  l10: "两台托盘不能同时进入转角",
  l11: "最后一段横渡仍需要右键",
  l16: "长途乘坐要留一格换乘",
  l03: "同一台升降台可以反向开动",
  l30: "联动时，收回一枚键就能刹车",
  l12: "先从最后的落脚点往回看",
  l31: "联动换向时可以保留另一枚键",
  l29: "可以先换乘，再收回上一枚键",
  l13: "中间的竖路可以步行",
  l14: "到达对岸后仍要回收竖键",
  l32: "中间的升降台要用两次",
  l17: "横键要留给上层的托盘",
  l18: "先找能从上方到达出口的轨道",
  l33: "第三台托盘能在联动暂停时走",
  l15: "末段可以从升降台侧面离开",
  l04: "横盘离开后仍要回来接应",
  l21: "最后一台托盘不必启动",
  l19: "每次换乘前先看下一条轨道",
  l34: "穿过竖井前，先把横盘送回来",
  l22: "出口旁的托盘可以当台阶",
  l23: "越过墙顶后，横盘还要再启动",
  l35: "末段要给下行托盘让路",
  l24: "先对准下方缺口，再看上方",
  l20: "最后一段要从右岸返回",
  l25: "绕过右岸后，横键还要再用",
  l36: "联动两端都可以反向借键",
  l26: "靠近出口时仍要再借一次横键",
};

export function clueFor(level: LevelData, state: GameState, action: Action) {
  if (!state.turn) return level.gates ? level.tagline : OPENINGS[level.id];
  const riding = ridingTray(state);
  switch (action.type) {
    case "wait": return "试试让托盘自己走";
    case "lend":
      if (level.gates?.some(g => g.dir === action.dir)) return "借出门上的方向键，门就会打开";
      if (level.linked?.includes(action.trayId)) return "留意联动的另一端";
      return riding?.id === action.trayId ? "留意脚下的托盘" : "留意身旁的托盘";
    case "recover": return "想想哪枚键可以收回";
    case "move": {
      const { dx, dy } = DIR_VECTORS[action.dir];
      const x = state.player.x + dx;
      const y = state.player.y + dy;
      if (x === level.exit.x && y === level.exit.y) return "出口就在一步之内";
      if (trayAt(state, x, y)) return "下一段可以搭乘托盘";
      if (riding) return "想想在哪里下车";
      if (state.trays.some(t => Math.abs(t.x - x) + Math.abs(t.y - y) === 1)) return "留意能借到键的距离";
      return "先找一处落脚点";
    }
  }
}
