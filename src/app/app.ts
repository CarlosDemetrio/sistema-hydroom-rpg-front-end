import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { InstalarService } from '@core/services/instalar.service';
import { PassosInstalarComponent } from '@shared/components/instalar/passos-instalar.component';
import { AvisoVersaoComponent } from '@shared/components/versao-nova/aviso-versao.component';
import { ThemeService } from '@services/theme.service';
import { AvisoAcordandoComponent } from '@shared/components/aviso-acordando/aviso-acordando.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastModule, AvisoAcordandoComponent, AvisoVersaoComponent, PassosInstalarComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly instalar = inject(InstalarService);

  constructor() {
    // O serviço aplica o tema salvo ao nascer; sem isto, telas sem o botão de tema
    // (configurações, login) abriam sempre no escuro.
    inject(ThemeService);
  }
}
