import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { ThemeService } from '@services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  constructor() {
    // O serviço aplica o tema salvo ao nascer; sem isto, telas sem o botão de tema
    // (configurações, login) abriam sempre no escuro.
    inject(ThemeService);
  }
}
