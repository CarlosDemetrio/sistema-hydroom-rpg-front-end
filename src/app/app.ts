import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { ThemeService } from '@services/theme.service';
import { AvisoAcordandoComponent } from '@shared/components/aviso-acordando/aviso-acordando.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastModule, AvisoAcordandoComponent],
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
