import { registerEnumType } from '@nestjs/graphql';

export enum Drivetrain {
  FWD = 'FWD',
  RWD = 'RWD',
  AWD = 'AWD',
}

registerEnumType(Drivetrain, { name: 'Drivetrain' });
