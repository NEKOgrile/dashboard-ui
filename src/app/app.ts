import { Component } from '@angular/core';
import { Router, RouterOutlet, NavigationStart, NavigationEnd, NavigationError } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.html',
})
export class AppComponent {
  constructor(private router: Router) {
    this.router.events.subscribe(e => {
      if (e instanceof NavigationError) console.error('NavError ->', e.error);
    });
  }
}
