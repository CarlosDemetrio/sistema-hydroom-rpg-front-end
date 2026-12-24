import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** Agrupa as telas do Mestre. O menu fica no MainLayoutComponent, um só por papel. */
@Component({
  selector: 'app-mestre-layout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet],
  template: `<router-outlet></router-outlet>`,
})
export class MestreLayoutComponent {}
