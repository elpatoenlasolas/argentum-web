import type { Inits } from './inits';

interface Character {
  idBody?: number;
  idHead?: number;
  idHelmet?: number;
  idWeapon?: number;
  idShield?: number;
  isNpc?: boolean;
}

// Standalone renderer for character preview (e.g., character selection screen).
// Used independently from the main Engine render loop.
export class RenderCharacters {
  private inits: Inits;
  private ctx: CanvasRenderingContext2D;
  private character: Character;
  private sX: number;
  private sY: number;
  private OffsetXHead: number = 8;

  constructor(inits: Inits, ctx: CanvasRenderingContext2D, character: Character, sX: number, sY: number) {
    this.inits = inits;
    this.ctx = ctx;
    this.character = character;
    this.sX = sX;
    this.sY = sY;
  }

  drawChar(): void {
    this.ctx.clearRect(0, 0, 80, 100);

    let grhRopa: number = 0;
    let grhWeapon: number = 0;
    let grhShield: number = 0;
    const frameCounter = 1;

    if (this.character.idBody) {
      grhRopa = this.inits.bodies[this.character.idBody][2];
    }
    if (this.character.idWeapon && !this.character.isNpc) {
      grhWeapon = this.inits.armas[this.character.idWeapon][2];
    }
    if (this.character.idShield && !this.character.isNpc) {
      grhShield = this.inits.escudos[this.character.idShield][2];
    }

    if (!grhRopa) return;
    const ropaGrh = this.inits.graphics[grhRopa];
    if (!ropaGrh || frameCounter <= 0 || Math.ceil(frameCounter) > (ropaGrh.numFrames ?? 0)) return;

    const graphicsGrhRopa = grhRopa ? this.inits.graphics[ropaGrh.frames![Math.ceil(frameCounter)]] : null;
    const graphicsGrhWeapon = grhWeapon ? this.inits.graphics[this.inits.graphics[grhWeapon].frames![Math.ceil(frameCounter)]] : null;
    const graphicsGrhShield = grhShield ? this.inits.graphics[this.inits.graphics[grhShield].frames![Math.ceil(frameCounter)]] : null;

    // Head
    if (this.character.idHead) {
      const grhCabeza = this.inits.heads[this.character.idHead][2];
      const graphicGrhHead = this.inits.graphics[grhCabeza];
      if (graphicGrhHead) {
        const bodyHeadOffset = this.character.idBody ? this.inits.bodies[this.character.idBody].headOffsetY : 0;
        const drawHead = () => {
          this.ctx.drawImage(
            this.inits.preCacheGraphics[graphicGrhHead.numFile],
            graphicGrhHead.sX, graphicGrhHead.sY,
            graphicGrhHead.width, graphicGrhHead.height,
            this.sX + this.OffsetXHead, this.sY + bodyHeadOffset - 34,
            graphicGrhHead.width, graphicGrhHead.height
          );
        };
        if (!this.inits.preCacheGraphics[graphicGrhHead.numFile]) {
          const img = new Image();
          img.src = '/static/graficos/' + graphicGrhHead.numFile + '.png';
          img.onload = () => { this.inits.preCacheGraphics[graphicGrhHead.numFile] = img; drawHead(); };
        } else {
          drawHead();
        }
      }
    }

    // Body
    if (graphicsGrhRopa) {
      const w = graphicsGrhRopa.width, h = graphicsGrhRopa.height;
      const tmpsX = this.sX - Math.floor((w * 16) / 32) + 16;
      const tmpsY = this.sY - Math.floor((h * 32) / 32) + 16;
      const drawBody = () => {
        this.ctx.drawImage(this.inits.preCacheGraphics[graphicsGrhRopa.numFile],
          graphicsGrhRopa.sX, graphicsGrhRopa.sY, w, h, tmpsX, tmpsY, w, h);
      };
      if (!this.inits.preCacheGraphics[graphicsGrhRopa.numFile]) {
        const img = new Image();
        img.src = '/static/graficos/' + graphicsGrhRopa.numFile + '.png';
        img.onload = () => { this.inits.preCacheGraphics[graphicsGrhRopa.numFile] = img; drawBody(); };
      } else {
        drawBody();
      }
    }

    // Helmet
    if (this.character.idHelmet) {
      const casco = this.inits.cascos[this.character.idHelmet];
      const grhHelmet = casco[2];
      const graphicGrhHelmet = this.inits.graphics[grhHelmet];
      if (graphicGrhHelmet) {
        const bodyHeadOffset = this.character.idBody ? this.inits.bodies[this.character.idBody].headOffsetY : 0;
        const drawHelmet = () => {
          this.ctx.drawImage(this.inits.preCacheGraphics[graphicGrhHelmet.numFile],
            graphicGrhHelmet.sX, graphicGrhHelmet.sY, graphicGrhHelmet.width, graphicGrhHelmet.height,
            this.sX + this.OffsetXHead + casco.offsetX, this.sY + bodyHeadOffset - 34 + casco.offsetY,
            graphicGrhHelmet.width, graphicGrhHelmet.height);
        };
        if (!this.inits.preCacheGraphics[graphicGrhHelmet.numFile]) {
          const img = new Image();
          img.src = '/static/graficos/' + graphicGrhHelmet.numFile + '.png';
          img.onload = () => { this.inits.preCacheGraphics[graphicGrhHelmet.numFile] = img; drawHelmet(); };
        } else {
          drawHelmet();
        }
      }
    }

    // Weapon
    if (graphicsGrhWeapon) {
      const w = graphicsGrhWeapon.width, h = graphicsGrhWeapon.height;
      const tmpsX = this.sX - Math.floor((w * 16) / 32) + 16;
      const tmpsY = this.sY - Math.floor((h * 32) / 32) + 12;
      const drawWeapon = () => {
        this.ctx.drawImage(this.inits.preCacheGraphics[graphicsGrhWeapon.numFile],
          graphicsGrhWeapon.sX, graphicsGrhWeapon.sY, w, h, tmpsX, tmpsY, w, h);
      };
      if (!this.inits.preCacheGraphics[graphicsGrhWeapon.numFile]) {
        const img = new Image();
        img.src = '/static/graficos/' + graphicsGrhWeapon.numFile + '.png';
        img.onload = () => { this.inits.preCacheGraphics[graphicsGrhWeapon.numFile] = img; drawWeapon(); };
      } else {
        drawWeapon();
      }
    }

    // Shield
    if (graphicsGrhShield) {
      const w = graphicsGrhShield.width, h = graphicsGrhShield.height;
      const tmpsX = this.sX - Math.floor((w * 16) / 32) + 16;
      const tmpsY = this.sY - Math.floor((h * 32) / 32) + 16;
      const drawShield = () => {
        this.ctx.drawImage(this.inits.preCacheGraphics[graphicsGrhShield.numFile],
          graphicsGrhShield.sX, graphicsGrhShield.sY, w, h, tmpsX, tmpsY, w, h);
      };
      if (!this.inits.preCacheGraphics[graphicsGrhShield.numFile]) {
        const img = new Image();
        img.src = '/static/graficos/' + graphicsGrhShield.numFile + '.png';
        img.onload = () => { this.inits.preCacheGraphics[graphicsGrhShield.numFile] = img; drawShield(); };
      } else {
        drawShield();
      }
    }
  }
}

export default RenderCharacters;
