import { registerEnumType } from '@nestjs/graphql';

export enum EnginePlacement {
  FRONT = 'FRONT',
  MID = 'MID',
  REAR = 'REAR',
}

registerEnumType(EnginePlacement, { name: 'EnginePlacement' });
