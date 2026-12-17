FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src
ADD https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git#0d4b073da96db8d015e50736d1552bbc7623224e /src/
RUN mkdir -p calculadora/db && mvn -B -ntp flyway:migrate -Dflyway.configFiles=flyway/flyway-pro.conf && mvn -B -ntp -Dmaven.test.skip=true package

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /src/target/api-regime-geral.jar app.jar
COPY --from=build /src/calculadora/db/calculadora-pro.db calculadora/db/calculadora-pro.db
COPY --from=build /src/LICENSE LICENSE-receita
USER 10001
CMD ["sh","-c","exec java -XX:TieredStopAtLevel=1 -jar app.jar --spring.profiles.active=offline --server.port=${PORT:-80} --server.forward-headers-strategy=framework"]

