import { Routes } from '@angular/router';
import { CreateParcelComponent } from './create-parcel/create-parcel.component';
import { LoginComponent } from './login/login.component';
import { ParcelHistoryComponent } from './parcel-history/parcel-history.component';
import { ProfileComponent } from './profile/profile.component';
import { UserManagementComponent } from './user-management/user-management.component';
import { authenticatedGuard, roleGuard } from './auth/auth.guards';

export const routes: Routes = [
  {
    path: 'create-parcel',
    component: CreateParcelComponent,
    canActivate: [authenticatedGuard],
    title: 'Parcel Management | Create Parcel',
  },
  {
    path: 'parcel-history',
    component: ParcelHistoryComponent,
    canActivate: [authenticatedGuard],
    title: 'Parcel Management | Parcel History',
  },
  {
    path: 'parcel-reports',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./parcel-reports/parcel-reports.component').then(
        (component) => component.ParcelReportsComponent,
      ),
    title: 'Parcel Management | Parcel Reports',
  },
  {
    path: 'profile',
    component: ProfileComponent,
    canActivate: [authenticatedGuard],
    title: 'Parcel Management | My Profile',
  },
  {
    path: 'user-management',
    component: UserManagementComponent,
    canActivate: [roleGuard('ADMIN')],
    title: 'Parcel Management | User Management',
  },
  {
    path: 'login',
    component: LoginComponent,
    title: 'Test Sample Management Portal | Sign in',
  },
  { path: 'dashboard', pathMatch: 'full', redirectTo: 'create-parcel' },
  { path: '', pathMatch: 'full', redirectTo: 'create-parcel' },
  { path: '**', redirectTo: 'login' },
];
