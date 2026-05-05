import EventEmitter from "node:events";
import { BehaviorSubject, combineLatest, Observable } from "rxjs";
import { inkLog } from "../ink-log.js";
import type { Operation } from "../Operation.js";
import { b16, h16, h32 } from "../utils/val-display.js";
import { CogFlags } from "./CogFlags.js";
import { CogProcessor } from "./CogProcessor.js";
import { CogRam } from "./CogRam.js";
import { CogRegisters } from "./CogRegisters.js";
import type { Hub } from "./Hub.js";
import type { SystemClock } from "./SystemClock.js";
import type { SystemCounter } from "./SystemCounter.js";

export class Cog extends EventEmitter {
  public debug = false;
  private ram: CogRam;
  private registers: CogRegisters;
  public readonly running$ = new BehaviorSubject<boolean>(false);
  private flags = new CogFlags();

  public readonly flags$: Observable<{ Z: boolean; C: boolean }>;

  private processor: CogProcessor;

  public readonly pc$: Observable<number>;
  public readonly currentOperation$: Observable<Operation | null>;

  private pinDir = new BehaviorSubject(0);
  private pinData = new BehaviorSubject(0);

  public readonly pinDir$ = this.pinDir.asObservable();
  public readonly pinData$ = this.pinData.asObservable();

  private programCounter$ = new BehaviorSubject<number>(0);

  constructor(
    systemClock: SystemClock,
    public readonly hub: Hub,
    systemCounter: SystemCounter,
    public readonly id: number
  ) {
    super();

    this.ram = new CogRam(this.id, this.debug);
    this.registers = new CogRegisters(systemCounter);
    this.processor = new CogProcessor(this, systemClock, this.running$);

    systemClock.tick$.subscribe(() => {
      this.emit("tick");
    });

    this.flags$ = combineLatest({ Z: this.flags.Z$, C: this.flags.C$ });

    this.processor.pc$.subscribe((pc) => this.programCounter$.next(pc));

    this.pc$ = this.programCounter$.asObservable();
    this.currentOperation$ = this.processor.currentOperation$.asObservable();

    combineLatest({
      dir: this.registers.dir$,
      in: this.registers.in$,
      out: this.registers.out$,
    }).subscribe((gpio) => {
      inkLog(`
COG ${this.id}
DIR   ${h16(gpio.dir)}
IN:   ${b16(gpio.in)} 
OUT:  ${b16(gpio.out)}       
`);
    });
  }

  public log(message: string) {
    process.stderr.write(`[COG ${this.id}] ${message}\n`);
  }

  start(par: number, address: number = 0) {
    this.log(`Starting at address ${h16(address)} and parameter ${par}`);
    this.registers.par = par;
    this.ram.loadFromRam(this.hub.mainRamReader, address);
    this.running$.next(true);
  }

  stop() {
    process.stderr.write(`[COG ${this.id}] Stopping\n`);
    this.running$.next(false);
  }

  getRam() {
    return this.ram;
  }

  isRunning() {
    return this.running$.getValue();
  }

  readRegister(index: number) {
    if (index >= 0x1f0) {
      return this.registers.readRegister(index);
    }
    return this.ram.readRegister(index);
  }

  readSRegister(index: number) {
    if (index >= 0x1f0) {
      return this.registers.readRegister(index);
    }
    let val = this.ram.readRegister(index);
    if (val & 0x8000_0000) {
      val = -((~val + 1) >>> 0);
    }
    return val;
  }

  writeRegister(index: number, value: number) {
    if (this.debug) {
      this.log(`Writing ${h32(value >>> 0)} to register ${h16(index)}`);
    }
    if (index >= 0x1f0) {
      this.registers.writeRegister(index, value);
    } else {
      this.ram.writeRegister(index, value);
    }
  }

  get pc() {
    return this.programCounter$.getValue();
  }

  get readAhead$() {
    return this.processor.readAhead$;
  }

  updateZFlag(set: boolean) {
    this.flags.Z = set;
  }
  updateCFlag(set: boolean) {
    this.flags.C = set;
  }

  get Z() {
    return this.flags.Z;
  }

  get C() {
    return this.flags.C;
  }

  resetPipeline() {
    this.processor.resetPipeline();
  }
}
