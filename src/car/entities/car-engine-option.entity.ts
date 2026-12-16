import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Car } from './car.entity';
import { Engine } from 'src/engine/engine.entity';

@ObjectType()
@Entity()
@Unique(['carId', 'engineId'])
export class CarEngineOption {
  @Field(() => ID)
  @PrimaryGeneratedColumn()
  id: number;

  @Field(() => Int)
  @Column()
  carId: number;

  @ManyToOne(() => Car, (car) => car.engineOptions, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'car_id' })
  car: Car;

  @Field(() => Int)
  @Column()
  engineId: number;

  @ManyToOne(() => Engine, (engine) => engine.carOptions, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'engine_id' })
  engine: Engine;
}
