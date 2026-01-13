import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { CompteursService, Stats, Compteur } from '../compteurs.service';
import { NgxChartsModule } from '@swimlane/ngx-charts';

type TagKey = 'KAPIA' | 'CAAS' | 'SSG' | 'autre';
type StatusKey = 'en_cours' | 'terminees' | 'total';
type SectionKey = 'global' | 'semaine' | 'range';
type TagCounts = Record<TagKey, number>;
type Timeframe = 'annee' | 'mois' | 'semaine' | 'jour';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxChartsModule, RouterModule],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent
  implements OnInit, AfterViewInit, OnDestroy {

  // ================= STATE =================
  loading = true;
  errorMsg = '';

  statsGlobales: Stats | null = null;
  statsSemaine: Stats | null = null;
  statsRange: Stats | null = null;

  fiches: Compteur[] = [];
  uniquesAll: Compteur[] = [];

  // 🔥 AUTRE exclu par défaut (persisté)
  excludeAutre = true;

  // dates
  dateDebut = '';
  dateFin = '';

  // modal
  isModalOpen = false;
  modalTitle = '';
  modalRows: Compteur[] = [];
  sortKey: 'num_fiche' | 'tag' | 'tsDebut' | 'tsFin' = 'tsDebut';
  sortDir: 'asc' | 'desc' = 'desc';

  // ================= CHARTS =================
  viewPie: [number, number] = [320, 220];
  showLegend = true;
  showLabels = true;
  doughnut = true;
  gradient = false;
  animations = true;

  globalPieEnCours: any[] = [];
  globalPieTerminees: any[] = [];
  globalPieTotal: any[] = [];

  semainePieEnCours: any[] = [];
  semainePieTerminees: any[] = [];
  semainePieTotal: any[] = [];

  rangePieEnCours: any[] = [];
  rangePieTerminees: any[] = [];
  rangePieTotal: any[] = [];

  // analytics
  viewLine: [number, number] = [800, 260];
  monthlySeries: any[] = [];
  priorityByGroupSeries: any[] = [];
  affectationSeries: any[] = [];

  priorityTimeframe: Timeframe = 'semaine';
  affectationTimeframe: Timeframe = 'semaine';

  @ViewChild('priorityChartContainer', { static: true })
  priorityChartContainer!: ElementRef<HTMLElement>;

  @ViewChild('affectationChartContainer', { static: true })
  affectationChartContainer!: ElementRef<HTMLElement>;

  priorityView: [number, number] = [900, 320];
  affectationView: [number, number] = [900, 320];

  private roP?: ResizeObserver;
  private roA?: ResizeObserver;

  constructor(
    private compteursService: CompteursService,
    private cdr: ChangeDetectorRef
  ) {}

  // ================= LIFECYCLE =================
  ngOnInit(): void {
    const saved = localStorage.getItem('excludeAutre');
    this.excludeAutre = saved !== null ? saved === 'true' : true;

    this.initDatesRangeParDefaut();
    this.loadAll();
  }

  ngAfterViewInit(): void {
    this.setupResizeObservers();
  }

  ngOnDestroy(): void {
    this.roP?.disconnect();
    this.roA?.disconnect();
  }

  // ================= HEADER =================
  toggleExcludeAutre() {
    this.excludeAutre = !this.excludeAutre;
    localStorage.setItem('excludeAutre', String(this.excludeAutre));

    this.refreshCharts();
    this.refreshAnalytics();
    this.cdr.markForCheck();
  }

  // ================= LOAD =================
  loadAll() {
    this.loading = true;

    this.compteursService.getStats().subscribe(s => this.statsGlobales = s);
    this.compteursService.getStatsSemaine().subscribe(s => this.statsSemaine = s);

    this.compteursService.getUniques().subscribe({
      next: rows => {
        this.uniquesAll = rows;
        this.fiches = rows;
        this.refreshCharts();
        this.refreshAnalytics();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorMsg = 'Erreur chargement données';
        this.loading = false;
      }
    });

    this.compteursService.getMonthly().subscribe(r => this.handleMonthlyRows(r));
  }

  appliquerFiltreDates() {
    if (!this.dateDebut || !this.dateFin) return;
    this.compteursService.getStatsRange(this.dateDebut, this.dateFin)
      .subscribe(s => {
        this.statsRange = s;
        this.refreshCharts();
        this.cdr.markForCheck();
      });
  }

  // ================= FILTRES =================
  private filterAutre(list: Compteur[]) {
    return this.excludeAutre
      ? list.filter(c => this.getTagFromCompteur(c) !== 'autre')
      : list;
  }

  get uniquesGlobal() {
    return this.filterAutre(this.uniquesAll);
  }

  get uniquesSemaine() {
    return this.filterAutre(
      this.uniquesAll.filter(c => this.isInLast7Days(c))
    );
  }

  get uniquesRange() {
    if (!this.dateDebut || !this.dateFin) return [];
    return this.filterAutre(
      this.uniquesAll.filter(c =>
        this.isInRange(c, this.dateDebut, this.dateFin)
      )
    );
  }

  // ================= UTILS =================
  private isEnCours(c: Compteur) {
    return !c.tsFin;
  }

  private isInLast7Days(c: Compteur) {
    if (!c.tsDebut) return false;
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return new Date(c.tsDebut) >= d;
  }

  private isInRange(c: Compteur, d1: string, d2: string) {
    if (!c.tsDebut) return false;
    const t = new Date(c.tsDebut).getTime();
    return t >= new Date(d1).getTime() && t <= new Date(d2).getTime();
  }

  private normalizeTag(tag?: string | null): TagKey {
    const t = (tag || 'autre').toLowerCase();
    if (t === 'kapia') return 'KAPIA';
    if (t === 'caas') return 'CAAS';
    if (t === 'ssg') return 'SSG';
    return 'autre';
  }

  private getTagFromCompteur(c: any): TagKey {
    return this.normalizeTag(c?.tag ?? c?.TAG);
  }

  getTagValue(row: any) {
    return row?.tag ?? 'autre';
  }

  getTagCounts(list: Compteur[], status: StatusKey): TagCounts {
    const filtered = list.filter(c =>
      status === 'total'
        ? true
        : status === 'en_cours'
        ? this.isEnCours(c)
        : !this.isEnCours(c)
    );
    const res: TagCounts = { KAPIA: 0, CAAS: 0, SSG: 0, autre: 0 };
    for (const c of filtered) res[this.getTagFromCompteur(c)]++;
    return res;
  }

  // ================= CHARTS =================
  private buildPie(list: Compteur[], status: StatusKey) {
    const c = this.getTagCounts(list, status);
    return [
      { name: 'KAPIA', value: c.KAPIA },
      { name: 'CAAS', value: c.CAAS },
      { name: 'SSG', value: c.SSG },
      { name: 'Autre', value: c.autre },
    ].filter(x => x.value > 0);
  }

  refreshCharts() {
    this.globalPieEnCours = this.buildPie(this.uniquesGlobal, 'en_cours');
    this.globalPieTerminees = this.buildPie(this.uniquesGlobal, 'terminees');
    this.globalPieTotal = this.buildPie(this.uniquesGlobal, 'total');

    this.semainePieEnCours = this.buildPie(this.uniquesSemaine, 'en_cours');
    this.semainePieTerminees = this.buildPie(this.uniquesSemaine, 'terminees');
    this.semainePieTotal = this.buildPie(this.uniquesSemaine, 'total');

    this.rangePieEnCours = this.buildPie(this.uniquesRange, 'en_cours');
    this.rangePieTerminees = this.buildPie(this.uniquesRange, 'terminees');
    this.rangePieTotal = this.buildPie(this.uniquesRange, 'total');
  }

  // ================= ANALYTICS =================
  refreshAnalytics() {
    this.buildPriorityByGroupSeries(this.uniquesSemaine);
    this.buildAffectationSeriesFromList(this.uniquesSemaine);
  }

  onAffectationTimeframeChange(tf: Timeframe) {
    this.affectationTimeframe = tf;
    const filtered = this.filterListByTimeframe(this.uniquesGlobal, tf);
    this.buildAffectationSeriesFromList(filtered);
    this.cdr.markForCheck();
  }

  onPriorityTimeframeChange(tf: Timeframe) {
    this.priorityTimeframe = tf;
    const filtered = this.filterListByTimeframe(this.uniquesGlobal, tf);
    this.buildPriorityByGroupSeries(filtered);
    this.cdr.markForCheck();
  }

  private filterListByTimeframe(list: Compteur[], tf: Timeframe): Compteur[] {
    const now = new Date();
    let start: Date | null = null;

    if (tf === 'annee') start = new Date(now.getFullYear(), 0, 1);
    if (tf === 'mois') start = new Date(now.getFullYear(), now.getMonth(), 1);
    if (tf === 'semaine') {
      start = new Date();
      start.setDate(now.getDate() - 7);
    }
    if (tf === 'jour') {
      start = new Date();
      start.setDate(now.getDate() - 1);
    }

    if (!start) return list;
    return list.filter(c => c.tsDebut && new Date(c.tsDebut) >= start);
  }

  buildPriorityByGroupSeries(list: Compteur[]) {
    const groups = ['KAPIA', 'CAAS', 'SSG', 'Autre'];
    const prios = ['P1', 'P2', 'P3', 'P4'];
    const map: any = {};
    groups.forEach(g => map[g] = { P1:0,P2:0,P3:0,P4:0 });

    for (const c of list) {
      const g = this.getTagFromCompteur(c) === 'autre'
        ? 'Autre'
        : this.getTagFromCompteur(c);
      const p = (c?.prio ?? 'P4').toUpperCase();
      map[g][prios.includes(p) ? p : 'P4']++;
    }

    this.priorityByGroupSeries = groups.map(g => ({
      name: g,
      series: prios.map(p => ({ name: p, value: map[g][p] }))
    }));
  }

  buildAffectationSeriesFromList(list: Compteur[]) {
    const map: any = {};
    for (const c of list) {
      const k = c?.equipe ?? c?.sct ?? 'Inconnu';
      map[k] = (map[k] || 0) + 1;
    }
    this.affectationSeries = Object.entries(map).map(
      ([k,v]: any) => ({ name: k, value: v })
    );
  }

  // ================= PIE CLICK =================
  onPieSelect(section: SectionKey, status: StatusKey, e: any) {
    const m: any = { KAPIA:'KAPIA', CAAS:'CAAS', SSG:'SSG', Autre:'autre' };
    this.openDetails(section, status, m[e?.name] ?? 'autre');
  }

  // ================= MODAL =================
  openDetails(section: SectionKey, status: StatusKey, tag: TagKey) {
    let base = this.uniquesAll;
    if (section === 'semaine') base = this.uniquesSemaine;
    if (section === 'range') base = this.uniquesRange;
    if (status === 'en_cours') base = base.filter(c => this.isEnCours(c));
    if (status === 'terminees') base = base.filter(c => !this.isEnCours(c));

    this.modalRows = base.filter(c => this.getTagFromCompteur(c) === tag);
    this.modalTitle = `${section} • ${status} • ${tag}`;
    this.isModalOpen = true;
  }

  closeModal() {
    this.isModalOpen = false;
  }

  toggleSort(key: any) {
    this.sortDir = this.sortKey === key && this.sortDir === 'asc' ? 'desc' : 'asc';
    this.sortKey = key;
    this.modalRows = [...this.modalRows].sort((a:any,b:any) =>
      (a[key] > b[key] ? 1 : -1) * (this.sortDir === 'asc' ? 1 : -1)
    );
  }

  // ================= RESIZE =================
  private setupResizeObservers() {
    if (typeof ResizeObserver === 'undefined') return;
    this.roP = new ResizeObserver(() =>
      this.priorityView = [this.priorityChartContainer.nativeElement.clientWidth, 320]
    );
    this.roA = new ResizeObserver(() =>
      this.affectationView = [this.affectationChartContainer.nativeElement.clientWidth, 320]
    );
    this.roP.observe(this.priorityChartContainer.nativeElement);
    this.roA.observe(this.affectationChartContainer.nativeElement);
  }

  private handleMonthlyRows(rows: any[]) {
    const map: any = {};
    rows.forEach((r: any) => {
      map[r.year] = map[r.year] || {};
      map[r.year][r.month] = r.count;
    });

    this.monthlySeries = Object.keys(map).map(y => ({
      name: y,
      series: Array.from({ length: 12 }, (_, i) => ({
        name: String(i + 1),
        value: map[y][i + 1] || 0,
      })),
    }));
  }

  initDatesRangeParDefaut() {
    const t = new Date();
    const d = new Date();
    d.setDate(t.getDate() - 7);
    this.dateDebut = d.toISOString().slice(0, 10);
    this.dateFin = t.toISOString().slice(0, 10);
  }

  logout() {
    localStorage.removeItem('access_token');
    window.location.href = '/login';
  }
}
