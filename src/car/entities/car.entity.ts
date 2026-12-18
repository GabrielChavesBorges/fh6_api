import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Engine } from 'src/engine/engine.entity';
import { Manufacturer } from 'src/manufacturer/manufacturer.entity';
import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { CarEngineOption } from './car-engine-option.entity';
import { Drivetrain } from 'src/common/enums/drivetrain.enum';
import { EnginePlacement } from 'src/common/enums/engine-placement.enum';

@ObjectType()
@Entity()
export class Car {
  @Field(() => ID)
  @PrimaryGeneratedColumn()
  id: number;

  @Field()
  @Column({ length: 100, unique: true })
  name: string;

  @Field(() => Int)
  @Column()
  manufacturerId: number;

  @Field(() => Manufacturer)
  @ManyToOne(() => Manufacturer, (manufacturer) => manufacturer.cars, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'manufacturer_id' })
  manufacturer: Manufacturer;

  @Field(() => Int)
  @Column()
  stockEngineId: number;

  @Field(() => Engine)
  @ManyToOne(() => Engine, (engine) => engine.cars, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'stock_engine_id' })
  stockEngine: Engine;

  @OneToMany(() => CarEngineOption, (option) => option.car)
  engineOptions: CarEngineOption[];

  @Field(() => Drivetrain)
  @Column({ type: 'enum', enum: Drivetrain })
  stockDrivetrain: Drivetrain;

  @Field(() => [Drivetrain])
  @Column({ type: 'set', enum: Drivetrain, default: [] })
  drivetrainOptions: Drivetrain[];

  @Field(() => EnginePlacement)
  @Column({ type: 'enum', enum: EnginePlacement })
  enginePlacement: EnginePlacement;

  // tires
  // suspension
  // brakes
  // aero
  // weight
  // power
  // PI

  // power curve
}
