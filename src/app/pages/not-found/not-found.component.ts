import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CardModule } from '@openng/optimus-ui/card';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [ButtonModule, CardModule],
  templateUrl: './not-found.component.html'
})
export class NotFoundComponent {
  private router = inject(Router);

  goHome() {
    this.router.navigate(['/dashboard']);
  }

  goBack() {
    window.history.back();
  }
}
