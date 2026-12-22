FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY gradlew build.gradle.kts settings.gradle.kts ./
COPY gradle gradle
COPY src/main src/main
RUN ./gradlew --no-daemon bootJar && cp $(ls build/libs/*.jar | grep -v plain) /app.jar

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app.jar /tmp/app.jar
RUN java -Djarmode=tools -jar /tmp/app.jar extract --destination . && rm /tmp/app.jar
# One start during the build records the loaded classes, so real starts skip most of that work.
# There is no database here, so this start leaves out the migrations.
RUN java -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh -Dspring.flyway.enabled=false -jar app.jar
ENV PORT=80 BIND_ADDRESS=0.0.0.0 API_DOCS=false
CMD ["java", "-XX:SharedArchiveFile=app.jsa", "-XX:TieredStopAtLevel=1", "-jar", "app.jar"]
