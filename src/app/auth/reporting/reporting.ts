import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgxChartsModule, Color, ScaleType } from '@swimlane/ngx-charts';
import { CompteursService, Compteur } from '../compteurs.service';

type Team = 'SSG' | 'CAAS' | 'KAPIA';
type Scope = 'Global' | Team;

@Component({
  selector: 'app-reporting',
  standalone: true,
  imports: [CommonModule, FormsModule, NgxChartsModule],
  templateUrl: './reporting.html',
  styleUrls: ['./reporting.scss'],
})
export class ReportingComponent implements OnInit {

  readonly teams: Team[] = ['SSG', 'CAAS', 'KAPIA'];
  readonly scopes: Scope[] = ['Global', 'SSG', 'CAAS', 'KAPIA'];

  pieView: [number, number] = [260, 260];
  barView: [number, number] = [420, 260];

  // separated stacked priorities per scope
  // use string index to satisfy Angular template indexing
  stackedPrioritiesByScope: Record<string, any[]> = {
    Global: [],
    SSG: [],
    CAAS: [],
    KAPIA: [],
  };
  stackedPrioritiesLegend: Record<string, any[]> = {
    Global: [],
    SSG: [],
    CAAS: [],
    KAPIA: [],
  };

  stackedStates: any[] = [];
  stockEvolutionSeries: any[] = [];

  prioritiesByTeam: Record<string, any[]> = { SSG: [], CAAS: [], KAPIA: [] };
  statesByTeam: Record<string, any[]> = { SSG: [], CAAS: [], KAPIA: [] };
  totalByTeam: Record<string, number> = { SSG: 0, CAAS: 0, KAPIA: 0 };

  priorityLegend: Record<string, any[]> = { SSG: [], CAAS: [], KAPIA: [] };
  stateLegend: Record<string, any[]> = { SSG: [], CAAS: [], KAPIA: [] };

  colorScheme: Color = {
    name: 'priorities',
    selectable: true,
    group: ScaleType.Ordinal,
    domain: ['#a6365c', '#6f9ce8', '#9b7aaa', '#9adbf2'],
  };

  stateScheme: Color = {
    name: 'states',
    selectable: true,
    group: ScaleType.Ordinal,
    domain: ['#6f9ce8', '#a6365c'],
  };

  timeFilter: 'jour' | 'semaine' | 'mois' | 'annee' | 'custom' = 'annee';
  dateDebut?: string;
  dateFin?: string;

  private allFiches: Compteur[] = [];
  filteredFiches: Compteur[] = [];

  showModal = false;
  modalTitle = '';
  selectedItems: Compteur[] = [];

  constructor(private service: CompteursService) {}

  ngOnInit(): void {
    this.service.getUniques().subscribe(fiches => {
      this.allFiches = fiches;
      this.applyTimeFilter();
    });
  }

  // =========================
  // FILTRE TEMPOREL
  // =========================
  setTimeFilter(mode: typeof this.timeFilter) {
    this.timeFilter = mode;
    this.applyTimeFilter();
  }

  applyCustomRange() {
    this.timeFilter = 'custom';
    this.applyTimeFilter();
  }

  private applyTimeFilter() {
    const now = new Date();

    this.filteredFiches = this.allFiches.filter(f => {
      if (!f.tsDebut) return false;
      const d = new Date(f.tsDebut);

      switch (this.timeFilter) {
        case 'jour':
          return d.toDateString() === now.toDateString();
        case 'semaine': {
          const weekAgo = new Date();
          weekAgo.setDate(now.getDate() - 7);
          return d >= weekAgo;
        }
        case 'mois':
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        case 'annee':
          return d.getFullYear() === now.getFullYear();
        case 'custom':
          if (!this.dateDebut || !this.dateFin) return true;
          return d >= new Date(this.dateDebut) && d <= new Date(this.dateFin);
        default:
          return true;
      }
    });

    // fallback only for year view (avoid showing all for other filters)
    if (this.filteredFiches.length === 0 && this.timeFilter === 'annee') {
      this.filteredFiches = [...this.allFiches];
    }

    this.refreshAllCharts();
  }

  // =========================
  // REBUILD COMPLET
  // =========================
  private refreshAllCharts() {
    const teamFiches = this.filteredFiches.filter(f =>
      this.teams.includes(((f as any).tag ?? '').toUpperCase() as Team)
    );

    this.buildSeparatedStackedPriorities(teamFiches);
    this.buildStackedStates(teamFiches);
    this.buildStockEvolution(teamFiches);

    for (const team of this.teams) {
      const list = teamFiches.filter(
        f => ((f as any).tag ?? '').toUpperCase() === team
      );

      const priorities = this.buildPriorities(list);
      const states = this.buildStates(list);

      this.prioritiesByTeam[team] = priorities;
      this.statesByTeam[team] = states;
      this.totalByTeam[team] = priorities.reduce((s, p) => s + p.value, 0);

      this.priorityLegend[team] = priorities.map((p, i) => ({
        label: `${p.name} : ${p.value}`,
        color: this.colorScheme.domain[i],
      }));

      this.stateLegend[team] = states.map((s, i) => ({
        label: `${s.name} : ${s.value}`,
        color: this.stateScheme.domain[i],
      }));
    }
  }

  // =========================
  // TABLEAUX PRIORITÉS SÉPARÉS
  // =========================
  private buildSeparatedStackedPriorities(fiches: Compteur[]) {
    for (const scope of this.scopes) {
      const list =
        scope === 'Global'
          ? fiches.filter(f => this.teams.includes(((f as any).tag ?? '').toUpperCase() as Team))
          : fiches.filter(f => ((f as any).tag ?? '').toUpperCase() === scope);

      this.stackedPrioritiesByScope[scope] = [
        {
          name: scope,
          series: this.buildPriorities(list),
        },
      ];
      // build legend for this scope
      const series = this.buildPriorities(list);
      this.stackedPrioritiesLegend[scope] = series.map((p: any, i: number) => ({
        label: `${p.name} : ${p.value}`,
        color: this.colorScheme.domain[i],
      }));
    }
  }

  // =========================
  // BUILDERS
  // =========================
  private buildPriorities(list: Compteur[]) {
    const counts: Record<string, number> = { P1: 0, P2: 0, P3: 0, P4: 0 };

    list.forEach(f => {
      const raw = (f as any).prio ?? (f as any).PRIO ?? (f as any).priorite ?? 'P4';
      const p = String(raw).toUpperCase();
      counts[['P1','P2','P3','P4'].includes(p) ? p : 'P4']++;
    });

    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .filter(v => v.value > 0);
  }

  private buildStates(list: Compteur[]) {
    let enCours = 0;
    let termine = 0;

    list.forEach(f => (!f.tsFin ? enCours++ : termine++));

    return [
      { name: 'En cours', value: enCours },
      { name: 'Terminé', value: termine },
    ];
  }

  private buildStackedStates(fiches: Compteur[]) {
    this.stackedStates = ['Global', ...this.teams].map(scope => {
      const list =
        scope === 'Global'
          ? fiches
          : fiches.filter(f => ((f as any).tag ?? '').toUpperCase() === scope);

      let enCours = 0;
      let termine = 0;

      list.forEach(f => (!f.tsFin ? enCours++ : termine++));

      return {
        name: scope,
        series: [
          { name: 'En cours', value: enCours },
          { name: 'Terminé', value: termine },
        ],
      };
    });
  }

  private buildStockEvolution(fiches: Compteur[]) {
    const weeks = [
      { label: 'S44', start: '2025-10-27', end: '2025-11-02' },
      { label: 'S45', start: '2025-11-03', end: '2025-11-09' },
      { label: 'S46', start: '2025-11-10', end: '2025-11-16' },
      { label: 'S47', start: '2025-11-17', end: '2025-11-23' },
      { label: 'S48', start: '2025-11-24', end: '2025-11-30' },
      { label: 'S49', start: '2025-12-01', end: '2025-12-07' },
      { label: 'S50', start: '2025-12-08', end: '2025-12-14' },
      { label: 'S51', start: '2025-12-15', end: '2025-12-21' },
    ];

    this.stockEvolutionSeries = this.teams.map(team => {
      const teamFiches = fiches.filter(f => ((f as any).tag ?? '').toUpperCase() === team);

      return {
        name: team,
        series: weeks.map(w => {
          const start = new Date(w.start);
          const end = new Date(w.end);

          const count = teamFiches.filter(f => {
            if (!f.tsDebut) return false;

            const debut = new Date(f.tsDebut);
            const fin = f.tsFin ? new Date(f.tsFin) : null;

            return debut <= end && (!fin || fin >= start);
          }).length;

          return { name: w.label, value: count };
        }),
      };
    });

    // Add Global as sum of teams
    const globalSeries = weeks.map(w => {
      const start = new Date(w.start);
      const end = new Date(w.end);

      const count = fiches.filter(f => {
        if (!f.tsDebut) return false;
        const tag = ((f as any).tag ?? '').toUpperCase();
        if (!this.teams.includes(tag as Team)) return false;

        const debut = new Date(f.tsDebut);
        const fin = f.tsFin ? new Date(f.tsFin) : null;

        return debut <= end && (!fin || fin >= start);
      }).length;

      return { name: w.label, value: count };
    });

    this.stockEvolutionSeries.unshift({
      name: 'Global',
      series: globalSeries,
    });
  }

  // Modal methods
  closeModal() {
    this.showModal = false;
  }

  onPrioritySelect(event: any, scope: string) {
    const priority = event.name; // e.g., 'P1'
    this.modalTitle = `${scope} - ${priority} (${event.value} éléments)`;
    this.selectedItems = this.filteredFiches.filter(f => {
      const tag = ((f as any).tag ?? '').toUpperCase();
      const matchesScope = scope === 'Global' ? this.teams.includes(tag) : tag === scope;
      const matchesPriority = ((f as any).prio ?? '').toUpperCase() === priority;
      return matchesScope && matchesPriority;
    });
    this.showModal = true;
  }

  onPieSelect(event: any, team: string, type: string) {
    if (type === 'priority') {
      const priority = event.name;
      this.modalTitle = `${team} - ${priority} (${event.value} éléments)`;
      this.selectedItems = this.filteredFiches.filter(f => {
        const tag = ((f as any).tag ?? '').toUpperCase();
        const matchesTeam = tag === team;
        const matchesPriority = ((f as any).prio ?? '').toUpperCase() === priority;
        return matchesTeam && matchesPriority;
      });
      this.showModal = true;
    }
  }
}
