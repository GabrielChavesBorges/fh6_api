import { Field, InputType, Int } from '@nestjs/graphql';
import { ArrayUnique, IsArray, IsEnum, IsInt, IsString, Length } from 'class-validator';
import { Drivetrain } from 'src/common/enums/drivetrain.enum';
import { EnginePlacement } from 'src/common/enums/engine-placement.enum';

@InputType()
export class CreateCarInput {
  @Field()
  @IsString()
  @Length(1, 100)
  name: string;

  @Field(() => Int)
  @IsInt()
  manufacturerId: number;

  @Field(() => Int)
  @IsInt()
  stockEngineId: number;

  @Field(() => [Int])
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  compatibleEngineIds: number[];

  @Field(() => Drivetrain)
  @IsEnum(Drivetrain)
  stockDrivetrain: Drivetrain;

  @Field(() => [Drivetrain], { defaultValue: [] })
  @IsArray()
  @ArrayUnique()
  @IsEnum(Drivetrain, { each: true })
  drivetrainOptions: Drivetrain[];

  @Field(() => EnginePlacement)
  @IsEnum(EnginePlacement)
  enginePlacement: EnginePlacement;
}
