import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../auth';
import { Router } from '@angular/router';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.scss'],
})
export class LoginComponent {
  username = '';
  password = '';
  errorMsg = '';

  constructor(private auth: AuthService, private router: Router) {
  }

onSubmit() {
  this.errorMsg = '';
  this.auth.login(this.username, this.password).subscribe({
    next: () => {
      this.router.navigate(['/dashboard']); // ⬅️ redirection ici
    },
    error: () => {
      this.errorMsg = 'Identifiants incorrects';
    },
  });
}

}
