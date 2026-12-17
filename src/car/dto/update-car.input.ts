import { Field, InputType, Int, PartialType } from '@nestjs/graphql';
import { IsInt } from 'class-validator';
import { CreateCarInput } from './create-car.input';
import { IsNotExplicitNull } from 'src/common/validation/is-not-explicit-null.decorator';
import { Drivetrain } from 'src/common/enums/drivetrain.enum';

@InputType()
export class UpdateCarInput extends PartialType(CreateCarInput, { omitDefaultValues: true }) {
  @Field(() => Int)
  @IsInt()
  id: number;

  @IsNotExplicitNull()
  name?: string;

  @IsNotExplicitNull()
  manufacturerId?: number;

  @IsNotExplicitNull()
  stockEngineId?: number;

  @IsNotExplicitNull()
  compatibleEngineIds?: number[];

  @IsNotExplicitNull()
  stockDrivetrain?: Drivetrain;

  @IsNotExplicitNull()
  drivetrainOptions?: Drivetrain[];
}
